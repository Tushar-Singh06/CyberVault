import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import axios from 'axios';

// Types
interface UploadFile {
  id: string;
  caseId: string;
  caseName: string;
  file: File;
  status: 'pending' | 'uploading' | 'completed' | 'failed' | 'paused';
  progress: number;
  sessionId?: string;
  uploadedChunks: number;
  totalChunks: number;
  speed: number;
  timeRemaining: number;
  error?: string;
}

interface GlobalUploadContextType {
  files: UploadFile[];
  addFiles: (files: File[], caseId: string, caseName: string) => void;
  removeFile: (fileId: string) => void;
  pauseUpload: (fileId: string) => void;
  resumeUpload: (fileId: string) => void;
  startUploads: (caseId?: string) => Promise<void>;
  pauseAllUploads: (caseId?: string) => void;
  getActiveUploadsCount: (caseId?: string) => number;
  getCaseUploads: (caseId: string) => UploadFile[];
  isUploading: boolean;
}

const GlobalUploadContext = createContext<GlobalUploadContextType | undefined>(undefined);

const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_CONCURRENT_UPLOADS = 3;

export const GlobalUploadProvider: React.FC<{ children: React.ReactNode; apiBaseUrl: string }> = ({ 
  children, 
  apiBaseUrl 
}) => {
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const activeUploadsRef = useRef<Set<string>>(new Set());
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const uploadQueueRef = useRef<string[]>([]);

  const calculateChunks = (fileSize: number): number => {
    return Math.ceil(fileSize / CHUNK_SIZE);
  };

  const addFiles = useCallback((newFiles: File[], caseId: string, caseName: string) => {
    const uploadFiles: UploadFile[] = newFiles.map(file => ({
      id: `${caseId}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      caseId,
      caseName,
      file,
      status: 'pending',
      progress: 0,
      uploadedChunks: 0,
      totalChunks: calculateChunks(file.size),
      speed: 0,
      timeRemaining: 0,
    }));

    setFiles(prev => [...prev, ...uploadFiles]);
    uploadQueueRef.current = [...uploadQueueRef.current, ...uploadFiles.map(f => f.id)];
  }, []);

  const removeFile = useCallback((fileId: string) => {
    const controller = abortControllersRef.current.get(fileId);
    if (controller) {
      controller.abort();
      abortControllersRef.current.delete(fileId);
    }

    setFiles(prev => prev.filter(f => f.id !== fileId));
    uploadQueueRef.current = uploadQueueRef.current.filter(id => id !== fileId);
    activeUploadsRef.current.delete(fileId);
  }, []);

  const pauseUpload = useCallback((fileId: string) => {
    const controller = abortControllersRef.current.get(fileId);
    if (controller) {
      controller.abort();
    }
    activeUploadsRef.current.delete(fileId);
    
    setFiles(prev => prev.map(f => 
      f.id === fileId ? { ...f, status: 'paused' as const } : f
    ));
  }, []);

  const resumeUpload = useCallback((fileId: string) => {
    setFiles(prev => prev.map(f => 
      f.id === fileId ? { ...f, status: 'pending' as const } : f
    ));
    
    if (!uploadQueueRef.current.includes(fileId)) {
      uploadQueueRef.current.push(fileId);
    }
  }, []);

  const initiateUploadSession = async (file: UploadFile): Promise<string> => {
    const token = localStorage.getItem("access_token");
    if (!token) throw new Error("No authentication token");

    const response = await axios.post(
      `${apiBaseUrl}/upload/initiate/`,
      {
        case_id: file.caseId,
        file_name: file.file.name,
        file_size: file.file.size,
        total_chunks: file.totalChunks,
      },
      { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data.id;
  };

  const uploadChunk = async (
    sessionId: string,
    chunkNumber: number,
    chunk: Blob,
    fileId: string,
    onProgress: (loaded: number, total: number) => void
  ): Promise<void> => {
    const token = localStorage.getItem("access_token");
    if (!token) throw new Error("No authentication token");

    const formData = new FormData();
    formData.append("session_id", sessionId);
    formData.append("chunk_number", chunkNumber.toString());
    formData.append("chunk", chunk);

    const controller = new AbortController();
    abortControllersRef.current.set(fileId, controller);

    await axios.post(`${apiBaseUrl}/upload/chunk/`, formData, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "multipart/form-data",
      },
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total) {
          onProgress(progressEvent.loaded, progressEvent.total);
        }
      },
      signal: controller.signal,
    });
  };

  const uploadFile = async (fileId: string): Promise<void> => {
    const file = files.find(f => f.id === fileId);
    if (!file) return;

    try {
      setFiles(prev => prev.map(f => 
        f.id === fileId ? { ...f, status: 'uploading' as const } : f
      ));

      const sessionId = await initiateUploadSession(file);
      
      setFiles(prev => prev.map(f => 
        f.id === fileId ? { ...f, sessionId } : f
      ));

      const startTime = Date.now();
      let uploadedBytes = 0;

      for (let chunkNumber = 0; chunkNumber < file.totalChunks; chunkNumber++) {
        if (abortControllersRef.current.get(fileId)?.signal.aborted) {
          throw new Error('Upload cancelled');
        }

        const start = chunkNumber * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, file.file.size);
        const chunk = file.file.slice(start, end);

        await uploadChunk(sessionId, chunkNumber, chunk, fileId, (loaded, total) => {
          const chunkProgress = (loaded / total) * 100;
          const overallProgress = ((chunkNumber + (chunkProgress / 100)) / file.totalChunks) * 100;
          
          const elapsed = (Date.now() - startTime) / 1000;
          const speed = uploadedBytes / elapsed;
          const remainingBytes = file.file.size - uploadedBytes;
          const timeRemaining = speed > 0 ? remainingBytes / speed : 0;

          setFiles(prev => prev.map(f => 
            f.id === fileId ? {
              ...f,
              progress: overallProgress,
              uploadedChunks: chunkNumber + 1,
              speed,
              timeRemaining,
            } : f
          ));
        });

        uploadedBytes += chunk.size;
      }

      setFiles(prev => prev.map(f => 
        f.id === fileId ? { ...f, status: 'completed' as const, progress: 100 } : f
      ));

    } catch (error: any) {
      if (error.name === 'CanceledError' || error.message === 'Upload cancelled') {
        setFiles(prev => prev.map(f => 
          f.id === fileId ? { ...f, status: 'paused' as const } : f
        ));
      } else {
        setFiles(prev => prev.map(f => 
          f.id === fileId ? { 
            ...f, 
            status: 'failed' as const, 
            error: error.response?.data?.error || error.message 
          } : f
        ));
      }
    } finally {
      activeUploadsRef.current.delete(fileId);
      abortControllersRef.current.delete(fileId);
      uploadQueueRef.current = uploadQueueRef.current.filter(id => id !== fileId);
      processQueue();
    }
  };

  const processQueue = useCallback(() => {
    const hasActiveUploads = Array.from(activeUploadsRef.current).length > 0;
    const hasPendingUploads = files.some(f => f.status === 'pending' || f.status === 'uploading');
    setIsUploading(hasActiveUploads || hasPendingUploads);

    while (
      uploadQueueRef.current.length > 0 && 
      activeUploadsRef.current.size < MAX_CONCURRENT_UPLOADS
    ) {
      const nextFileId = uploadQueueRef.current.find(id => {
        const file = files.find(f => f.id === id);
        return file && file.status === 'pending';
      });

      if (!nextFileId) break;

      activeUploadsRef.current.add(nextFileId);
      uploadFile(nextFileId);
    }
  }, [files]);

  const startUploads = useCallback(async (caseId?: string) => {
    const filesToUpload = caseId 
      ? files.filter(f => f.caseId === caseId && f.status === 'pending')
      : files.filter(f => f.status === 'pending');

    filesToUpload.forEach(file => {
      if (!uploadQueueRef.current.includes(file.id)) {
        uploadQueueRef.current.push(file.id);
      }
    });

    setIsUploading(true);
    processQueue();
  }, [files, processQueue]);

  const pauseAllUploads = useCallback((caseId?: string) => {
    const filesToPause = caseId 
      ? files.filter(f => f.caseId === caseId && f.status === 'uploading')
      : files.filter(f => f.status === 'uploading');

    filesToPause.forEach(file => {
      const controller = abortControllersRef.current.get(file.id);
      if (controller) {
        controller.abort();
      }
      activeUploadsRef.current.delete(file.id);
    });

    setFiles(prev => prev.map(f => 
      filesToPause.some(pf => pf.id === f.id) ? { ...f, status: 'paused' as const } : f
    ));
    
    setIsUploading(false);
  }, [files]);

  const getActiveUploadsCount = useCallback((caseId?: string) => {
    return files.filter(f => {
      const isUploading = f.status === 'uploading' || f.status === 'pending';
      return caseId ? isUploading && f.caseId === caseId : isUploading;
    }).length;
  }, [files]);

  const getCaseUploads = useCallback((caseId: string) => {
    return files.filter(f => f.caseId === caseId);
  }, [files]);

  return (
    <GlobalUploadContext.Provider value={{
      files,
      addFiles,
      removeFile,
      pauseUpload,
      resumeUpload,
      startUploads,
      pauseAllUploads,
      getActiveUploadsCount,
      getCaseUploads,
      isUploading,
    }}>
      {children}
    </GlobalUploadContext.Provider>
  );
};

export const useGlobalUpload = () => {
  const context = useContext(GlobalUploadContext);
  if (!context) {
    throw new Error('useGlobalUpload must be used within GlobalUploadProvider');
  }
  return context;
};