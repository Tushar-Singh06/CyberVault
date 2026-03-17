// import { useState, useCallback, useRef } from "react";
// import axios from "axios";
// import { UploadCloud, X, Play, Pause, RotateCcw, CheckCircle, AlertCircle, Clock } from "lucide-react";
// import { toast } from "react-toastify";
// import "react-toastify/dist/ReactToastify.css";
// import { API_BASE_URL } from "../config/api";

// interface UploadFile {
//   id: string;
//   file: File;
//   status: 'pending' | 'uploading' | 'completed' | 'failed' | 'paused';
//   progress: number;
//   sessionId?: string;
//   uploadedChunks: number;
//   totalChunks: number;
//   speed: number; // bytes per second
//   timeRemaining: number; // seconds
//   error?: string;
// }

// interface EnhancedFileUploaderProps {
//   caseId: string | undefined;
//   onUploadComplete: () => void;
// }

// const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB chunks for large files
// const MAX_CONCURRENT_UPLOADS = 3;

// const EnhancedFileUploader: React.FC<EnhancedFileUploaderProps> = ({ caseId, onUploadComplete }) => {
//   const [files, setFiles] = useState<UploadFile[]>([]);
//   const [isUploading, setIsUploading] = useState(false);
//   const [globalProgress, setGlobalProgress] = useState(0);
//   const uploadQueueRef = useRef<UploadFile[]>([]);
//   const activeUploadsRef = useRef<Set<string>>(new Set());
//   const abortControllersRef = useRef<Map<string, AbortController>>(new Map());

//   // Format file size for display
//   const formatFileSize = (bytes: number): string => {
//     if (bytes === 0) return '0 Bytes';
//     const k = 1024;
//     const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
//     const i = Math.floor(Math.log(bytes) / Math.log(k));
//     return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
//   };

//   // Format time for display
//   const formatTime = (seconds: number): string => {
//     if (seconds === Infinity || isNaN(seconds)) return '∞';
//     const hours = Math.floor(seconds / 3600);
//     const minutes = Math.floor((seconds % 3600) / 60);
//     const secs = Math.floor(seconds % 60);
    
//     if (hours > 0) {
//       return `${hours}h ${minutes}m ${secs}s`;
//     } else if (minutes > 0) {
//       return `${minutes}m ${secs}s`;
//     } else {
//       return `${secs}s`;
//     }
//   };

//   // Calculate total chunks for a file
//   const calculateChunks = (fileSize: number): number => {
//     return Math.ceil(fileSize / CHUNK_SIZE);
//   };

//   // Handle file drop
//   const handleDrop = useCallback((event: React.DragEvent<HTMLDivElement>) => {
//     event.preventDefault();
//     const droppedFiles = Array.from(event.dataTransfer.files);
//     addFiles(droppedFiles);
//   }, []);

//   // Handle file selection
//   const handleFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
//     if (event.target.files) {
//       const selectedFiles = Array.from(event.target.files);
//       addFiles(selectedFiles);
//     }
//   }, []);

//   // Add files to upload queue
//   const addFiles = useCallback((newFiles: File[]) => {
//     const uploadFiles: UploadFile[] = newFiles.map(file => ({
//       id: Math.random().toString(36).substr(2, 9),
//       file,
//       status: 'pending',
//       progress: 0,
//       uploadedChunks: 0,
//       totalChunks: calculateChunks(file.size),
//       speed: 0,
//       timeRemaining: 0,
//     }));

//     setFiles(prev => [...prev, ...uploadFiles]);
//     uploadQueueRef.current = [...uploadQueueRef.current, ...uploadFiles];
//   }, []);

//   // Remove file from queue
//   const removeFile = useCallback((fileId: string) => {
//     // Cancel upload if in progress
//     const controller = abortControllersRef.current.get(fileId);
//     if (controller) {
//       controller.abort();
//       abortControllersRef.current.delete(fileId);
//     }

//     setFiles(prev => prev.filter(f => f.id !== fileId));
//     uploadQueueRef.current = uploadQueueRef.current.filter(f => f.id !== fileId);
//     activeUploadsRef.current.delete(fileId);
//   }, []);

//   // Pause/Resume upload
//   const toggleUpload = useCallback((fileId: string) => {
//     setFiles(prev => prev.map(f => {
//       if (f.id === fileId) {
//         if (f.status === 'uploading') {
//           // Pause
//           const controller = abortControllersRef.current.get(fileId);
//           if (controller) {
//             controller.abort();
//           }
//           activeUploadsRef.current.delete(fileId);
//           return { ...f, status: 'paused' as const };
//         } else if (f.status === 'paused') {
//           // Resume
//           return { ...f, status: 'pending' as const };
//         }
//       }
//       return f;
//     }));
//   }, []);

//   // Initiate chunked upload session
//   const initiateUploadSession = async (file: UploadFile): Promise<string> => {
//     try {
//       const token = localStorage.getItem("access_token");
//       if (!token) {
//         throw new Error("No authentication token");
//       }
      
//       console.log(`Initiating upload for ${file.file.name} to case ${caseId}`);
      
//       const response = await axios.post(
//         `${API_BASE_URL}/upload/initiate/`,
//         {
//           case_id: caseId,
//           file_name: file.file.name,
//           file_size: file.file.size,
//           total_chunks: file.totalChunks,
//         },
//         {
//           headers: { Authorization: `Bearer ${token}` },
//         }
//       );
      
//       console.log(`Upload session created: ${response.data.id}`);
//       return response.data.id;
//     } catch (error: any) {
//       console.error("Failed to initiate upload session:", error);
//       throw new Error(error.response?.data?.error || error.message || "Failed to initiate upload");
//     }
//   };

//   // Upload a single chunk
//   const uploadChunk = async (
//     sessionId: string,
//     chunkNumber: number,
//     chunk: Blob,
//     fileId: string,
//     onProgress: (loaded: number, total: number) => void
//   ): Promise<void> => {
//     try {
//       const token = localStorage.getItem("access_token");
//       if (!token) {
//         throw new Error("No authentication token");
//       }
      
//       const formData = new FormData();
//       formData.append("session_id", sessionId);
//       formData.append("chunk_number", chunkNumber.toString());
//       formData.append("chunk", chunk);

//       const controller = new AbortController();
//       abortControllersRef.current.set(fileId, controller);

//       await axios.post(
//         `${API_BASE_URL}/upload/chunk/`,
//         formData,
//         {
//           headers: {
//             Authorization: `Bearer ${token}`,
//             "Content-Type": "multipart/form-data",
//           },
//           onUploadProgress: (progressEvent) => {
//             if (progressEvent.total) {
//               onProgress(progressEvent.loaded, progressEvent.total);
//             }
//           },
//           signal: controller.signal,
//         }
//       );
//     } catch (error: any) {
//       if (error.name === 'CanceledError' || error.code === 'ERR_CANCELED') {
//         throw new Error('Upload cancelled');
//       }
//       console.error(`Failed to upload chunk ${chunkNumber}:`, error);
//       throw new Error(error.response?.data?.error || error.message || `Failed to upload chunk ${chunkNumber}`);
//     }
//   };

//   // Upload a single file
//   const uploadFile = async (file: UploadFile): Promise<void> => {
//     try {
//       // Update status to uploading
//       setFiles(prev => prev.map(f => 
//         f.id === file.id ? { ...f, status: 'uploading' as const } : f
//       ));

//       // Initiate upload session
//       const sessionId = await initiateUploadSession(file);
      
//       setFiles(prev => prev.map(f => 
//         f.id === file.id ? { ...f, sessionId } : f
//       ));

//       const startTime = Date.now();
//       let uploadedBytes = 0;

//       // Upload chunks
//       for (let chunkNumber = 0; chunkNumber < file.totalChunks; chunkNumber++) {
//         // Check if upload was cancelled
//         if (abortControllersRef.current.get(file.id)?.signal.aborted) {
//           throw new Error('Upload cancelled');
//         }

//         const start = chunkNumber * CHUNK_SIZE;
//         const end = Math.min(start + CHUNK_SIZE, file.file.size);
//         const chunk = file.file.slice(start, end);

//         await uploadChunk(sessionId, chunkNumber, chunk, file.id, (loaded, total) => {
//           const chunkProgress = (loaded / total) * 100;
//           const overallProgress = ((chunkNumber + (chunkProgress / 100)) / file.totalChunks) * 100;
          
//           // Calculate speed and time remaining
//           const elapsed = (Date.now() - startTime) / 1000;
//           const speed = uploadedBytes / elapsed;
//           const remainingBytes = file.file.size - uploadedBytes;
//           const timeRemaining = speed > 0 ? remainingBytes / speed : 0;

//           setFiles(prev => prev.map(f => 
//             f.id === file.id ? {
//               ...f,
//               progress: overallProgress,
//               uploadedChunks: chunkNumber + 1,
//               speed,
//               timeRemaining,
//             } : f
//           ));
//         });

//         uploadedBytes += chunk.size;
//       }

//       // Mark as completed
//       setFiles(prev => prev.map(f => 
//         f.id === file.id ? { ...f, status: 'completed' as const, progress: 100 } : f
//       ));

//       toast.success(`${file.file.name} uploaded successfully!`, {
//         position: "top-right",
//         autoClose: 3000,
//       });

//     } catch (error: any) {
//       if (error.name === 'CanceledError' || error.message === 'Upload cancelled') {
//         setFiles(prev => prev.map(f => 
//           f.id === file.id ? { ...f, status: 'paused' as const } : f
//         ));
//       } else {
//         setFiles(prev => prev.map(f => 
//           f.id === file.id ? { 
//             ...f, 
//             status: 'failed' as const, 
//             error: error.response?.data?.error || error.message 
//           } : f
//         ));
//         toast.error(`Failed to upload ${file.file.name}: ${error.response?.data?.error || error.message}`, {
//           position: "top-right",
//           autoClose: 5000,
//         });
//       }
//     } finally {
//       activeUploadsRef.current.delete(file.id);
//       abortControllersRef.current.delete(file.id);
//     }
//   };

//   // Process upload queue
//   const processUploadQueue = useCallback(async () => {
//     while (uploadQueueRef.current.length > 0 && activeUploadsRef.current.size < MAX_CONCURRENT_UPLOADS) {
//       const pendingFile = uploadQueueRef.current.find(f => f.status === 'pending');
//       if (!pendingFile) break;

//       activeUploadsRef.current.add(pendingFile.id);
//       uploadFile(pendingFile).finally(() => {
//         // Remove from queue after completion
//         uploadQueueRef.current = uploadQueueRef.current.filter(f => f.id !== pendingFile.id);
//       });
//     }
//   }, []);

//   // Start uploads
//   const startUploads = useCallback(async () => {
//     if (!caseId) {
//       toast.error("Please select a case first", { position: "top-right" });
//       return;
//     }

//     setIsUploading(true);
//     setGlobalProgress(0);

//     // Start processing queue
//     await processUploadQueue();

//     // Monitor progress
//     const progressInterval = setInterval(() => {
//       const totalFiles = files.length;
//       const completedFiles = files.filter(f => f.status === 'completed').length;
//       const totalProgress = files.reduce((sum, f) => sum + f.progress, 0);
//       const averageProgress = totalFiles > 0 ? totalProgress / totalFiles : 0;
      
//       setGlobalProgress(averageProgress);

//       // Check if all uploads are complete
//       if (completedFiles === totalFiles && totalFiles > 0) {
//         clearInterval(progressInterval);
//         setIsUploading(false);
//         onUploadComplete();
//         toast.success("All files uploaded successfully!", { position: "top-right" });
//       }
//     }, 1000);
//   }, [caseId, files, processUploadQueue, onUploadComplete]);

//   // Cancel all uploads
//   const cancelAllUploads = useCallback(() => {
//     abortControllersRef.current.forEach(controller => controller.abort());
//     abortControllersRef.current.clear();
//     activeUploadsRef.current.clear();
    
//     setFiles(prev => prev.map(f => 
//       f.status === 'uploading' ? { ...f, status: 'paused' as const } : f
//     ));
    
//     setIsUploading(false);
//     toast.info("All uploads cancelled", { position: "top-right" });
//   }, []);

//   // Get status icon
//   const getStatusIcon = (status: UploadFile['status']) => {
//     switch (status) {
//       case 'completed':
//         return <CheckCircle className="w-4 h-4 text-green-500" />;
//       case 'failed':
//         return <AlertCircle className="w-4 h-4 text-red-500" />;
//       case 'uploading':
//         return <Clock className="w-4 h-4 text-blue-500 animate-spin" />;
//       case 'paused':
//         return <Pause className="w-4 h-4 text-yellow-500" />;
//       default:
//         return <Clock className="w-4 h-4 text-gray-400" />;
//     }
//   };

//   return (
//     <div className="space-y-6">
//       {/* Upload Area */}
//       <div className="border-dashed border-2 border-gray-300 p-6 rounded-lg text-center">
//         <div
//           onDrop={handleDrop}
//           onDragOver={(e) => e.preventDefault()}
//           className="p-6 border border-dashed border-gray-300 rounded-lg bg-gray-50 hover:bg-gray-100 cursor-pointer transition-colors"
//         >
//           <UploadCloud className="w-10 h-10 mx-auto text-blue-500 mb-2" />
//           <p className="text-gray-500 mb-2">Drag & drop files here</p>
//           <p className="text-sm text-gray-400">Supports large files up to 80GB+</p>
//         </div>

//         <label className="mt-2 inline-block cursor-pointer text-blue-600 hover:text-blue-800">
//           <input type="file" multiple onChange={handleFileChange} className="hidden" />
//           Browse Files
//         </label>
//       </div>

//       {/* Global Progress */}
//       {isUploading && (
//         <div className="bg-white rounded-lg shadow p-4">
//           <div className="flex justify-between items-center mb-2">
//             <h3 className="font-semibold">Overall Progress</h3>
//             <span className="text-sm text-gray-500">{globalProgress.toFixed(1)}%</span>
//           </div>
//           <div className="w-full bg-gray-200 rounded-full h-3">
//             <div
//               className="bg-blue-600 h-3 rounded-full transition-all duration-300"
//               style={{ width: `${globalProgress}%` }}
//             />
//           </div>
//         </div>
//       )}

//       {/* File List */}
//       {files.length > 0 && (
//         <div className="bg-white rounded-lg shadow">
//           <div className="p-4 border-b">
//             <div className="flex justify-between items-center">
//               <h3 className="font-semibold">Upload Queue ({files.length} files)</h3>
//               <div className="flex gap-2">
//                 {!isUploading ? (
//                   <button
//                     onClick={startUploads}
//                     className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
//                   >
//                     <Play className="w-4 h-4" />
//                     Start Upload
//                   </button>
//                 ) : (
//                   <button
//                     onClick={cancelAllUploads}
//                     className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
//                   >
//                     <X className="w-4 h-4" />
//                     Cancel All
//                   </button>
//                 )}
//               </div>
//             </div>
//           </div>

//           <div className="divide-y divide-gray-200 max-h-96 overflow-y-auto">
//             {files.map((file) => (
//               <div key={file.id} className="p-4">
//                 <div className="flex items-center justify-between mb-2">
//                   <div className="flex items-center gap-3">
//                     {getStatusIcon(file.status)}
//                     <div>
//                       <p className="font-medium text-sm">{file.file.name}</p>
//                       <p className="text-xs text-gray-500">
//                         {formatFileSize(file.file.size)} • {file.uploadedChunks}/{file.totalChunks} chunks
//                       </p>
//                     </div>
//                   </div>
                  
//                   <div className="flex items-center gap-2">
//                     {file.status === 'uploading' && (
//                       <div className="text-right text-xs text-gray-500">
//                         <p>{formatFileSize(file.speed)}/s</p>
//                         <p>{formatTime(file.timeRemaining)} remaining</p>
//                       </div>
//                     )}
                    
//                     {file.status === 'pending' || file.status === 'paused' ? (
//                       <button
//                         onClick={() => toggleUpload(file.id)}
//                         className="p-1 text-blue-600 hover:text-blue-800"
//                       >
//                         <Play className="w-4 h-4" />
//                       </button>
//                     ) : file.status === 'uploading' ? (
//                       <button
//                         onClick={() => toggleUpload(file.id)}
//                         className="p-1 text-yellow-600 hover:text-yellow-800"
//                       >
//                         <Pause className="w-4 h-4" />
//                       </button>
//                     ) : null}
                    
//                     <button
//                       onClick={() => removeFile(file.id)}
//                       className="p-1 text-red-600 hover:text-red-800"
//                     >
//                       <X className="w-4 h-4" />
//                     </button>
//                   </div>
//                 </div>

//                 {/* Progress Bar */}
//                 <div className="w-full bg-gray-200 rounded-full h-2">
//                   <div
//                     className={`h-2 rounded-full transition-all duration-300 ${
//                       file.status === 'completed' ? 'bg-green-500' :
//                       file.status === 'failed' ? 'bg-red-500' :
//                       file.status === 'uploading' ? 'bg-blue-500' :
//                       'bg-gray-400'
//                     }`}
//                     style={{ width: `${file.progress}%` }}
//                   />
//                 </div>

//                 {/* Error Message */}
//                 {file.error && (
//                   <p className="text-red-500 text-xs mt-1">{file.error}</p>
//                 )}
//               </div>
//             ))}
//           </div>
//         </div>
//       )}
//     </div>
//   );
// };

// export default EnhancedFileUploader;


import { useState, useCallback, useRef, useEffect } from "react";
import axios from "axios";
import { UploadCloud, X, Play, Pause, CheckCircle, AlertCircle, Clock } from "lucide-react";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { API_BASE_URL } from "../config/api";

interface UploadFile {
  id: string;
  file: File;
  status: 'pending' | 'uploading' | 'completed' | 'failed' | 'paused';
  progress: number;
  sessionId?: string;
  uploadedChunks: number;
  totalChunks: number;
  speed: number; // bytes per second
  timeRemaining: number; // seconds
  error?: string;
}

interface EnhancedFileUploaderProps {
  caseId: string | undefined;
  onUploadComplete: () => void;
}

const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_CONCURRENT_UPLOADS = 3;

const EnhancedFileUploader: React.FC<EnhancedFileUploaderProps> = ({ caseId, onUploadComplete }) => {
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [globalProgress, setGlobalProgress] = useState(0);

  const uploadQueueRef = useRef<string[]>([]); // store file IDs instead of objects (prevents stale refs)
  const activeUploadsRef = useRef<Set<string>>(new Set());
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());

  // Format file size
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Format time
  const formatTime = (seconds: number): string => {
    if (seconds === Infinity || isNaN(seconds)) return '∞';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    if (hours > 0) return `${hours}h ${minutes}m ${secs}s`;
    if (minutes > 0) return `${minutes}m ${secs}s`;
    return `${secs}s`;
  };

  const calculateChunks = (fileSize: number): number => Math.ceil(fileSize / CHUNK_SIZE);

  // Handle file drop
  const handleDrop = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const droppedFiles = Array.from(event.dataTransfer.files);
    addFiles(droppedFiles);
  }, []);

  // Handle file selection
  const handleFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      const selectedFiles = Array.from(event.target.files);
      addFiles(selectedFiles);
      event.target.value = ""; // allow re-selecting same files
    }
  }, []);

  // Add files to upload queue
  const addFiles = useCallback((newFiles: File[]) => {
    const uploadFiles: UploadFile[] = newFiles.map(file => {
      const id = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
      return {
        id,
        file,
        status: 'pending',
        progress: 0,
        uploadedChunks: 0,
        totalChunks: calculateChunks(file.size),
        speed: 0,
        timeRemaining: 0,
      };
    });

    setFiles(prev => {
      const merged = [...prev, ...uploadFiles];
      // enqueue IDs for new pending files
      uploadFiles.forEach(f => uploadQueueRef.current.push(f.id));
      return merged;
    });
  }, []);

  // Remove file from queue
  const removeFile = useCallback((fileId: string) => {
    const controller = abortControllersRef.current.get(fileId);
    if (controller) {
      controller.abort();
      abortControllersRef.current.delete(fileId);
    }

    activeUploadsRef.current.delete(fileId);
    uploadQueueRef.current = uploadQueueRef.current.filter(id => id !== fileId);

    setFiles(prev => prev.filter(f => f.id !== fileId));
  }, []);

  // Initiate session
  const initiateUploadSession = async (file: UploadFile): Promise<string> => {
    const token = localStorage.getItem("access_token");
    if (!token) throw new Error("No authentication token");

    const response = await axios.post(
      `${API_BASE_URL}/upload/initiate/`,
      {
        case_id: caseId,
        file_name: file.file.name,
        file_size: file.file.size,
        total_chunks: file.totalChunks,
      },
      { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data.id;
  };

  // Upload a chunk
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

    await axios.post(`${API_BASE_URL}/upload/chunk/`, formData, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "multipart/form-data",
      },
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total) onProgress(progressEvent.loaded, progressEvent.total);
      },
      signal: controller.signal,
    });
  };

  // Process queue (starts more uploads when slots are free)
  const processUploadQueue = useCallback(() => {
    if (!isUploading) return;

    while (activeUploadsRef.current.size < MAX_CONCURRENT_UPLOADS && uploadQueueRef.current.length > 0) {
      const nextId = uploadQueueRef.current.shift();
      if (!nextId) break;

      const nextFile = files.find(f => f.id === nextId);
      if (!nextFile) continue;

      // only pending items should start
      if (nextFile.status !== "pending") continue;

      activeUploadsRef.current.add(nextId);

      uploadFile(nextFile)
        .catch(() => void 0)
        .finally(() => {
          activeUploadsRef.current.delete(nextId);
          abortControllersRef.current.delete(nextId);
          // Try to start next queued files automatically
          setTimeout(() => processUploadQueue(), 0);
        });
    }
  }, [files, isUploading]);

  // Upload one file
  const uploadFile = async (file: UploadFile): Promise<void> => {
    try {
      setFiles(prev => prev.map(f => f.id === file.id ? { ...f, status: "uploading", error: undefined } : f));

      const sessionId = await initiateUploadSession(file);
      setFiles(prev => prev.map(f => f.id === file.id ? { ...f, sessionId } : f));

      const startTime = Date.now();

      // bytes uploaded from completed chunks
      let uploadedBytesCompleted = 0;

      for (let chunkNumber = file.uploadedChunks; chunkNumber < file.totalChunks; chunkNumber++) {
        const ctrl = abortControllersRef.current.get(file.id);
        if (ctrl?.signal.aborted) throw new Error("Upload cancelled");

        const start = chunkNumber * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, file.file.size);
        const chunk = file.file.slice(start, end);
        const chunkSize = end - start;

        await uploadChunk(sessionId, chunkNumber, chunk, file.id, (loaded, total) => {
          const chunkProgress = total > 0 ? loaded / total : 0;

          const uploadedBytesLive = uploadedBytesCompleted + (chunkProgress * chunkSize);
          const elapsed = (Date.now() - startTime) / 1000;
          const speed = elapsed > 0 ? uploadedBytesLive / elapsed : 0;
          const remainingBytes = file.file.size - uploadedBytesLive;
          const timeRemaining = speed > 0 ? remainingBytes / speed : 0;

          const overallProgress = (uploadedBytesLive / file.file.size) * 100;

          setFiles(prev => prev.map(f => f.id === file.id ? {
            ...f,
            progress: Math.min(100, overallProgress),
            uploadedChunks: chunkNumber + (chunkProgress >= 1 ? 1 : 0),
            speed,
            timeRemaining,
          } : f));
        });

        // chunk finished
        uploadedBytesCompleted += chunkSize;

        setFiles(prev => prev.map(f => f.id === file.id ? {
          ...f,
          uploadedChunks: chunkNumber + 1,
        } : f));
      }

      setFiles(prev => prev.map(f => f.id === file.id ? { ...f, status: "completed", progress: 100 } : f));

      toast.success(`${file.file.name} uploaded successfully!`, { position: "top-right", autoClose: 3000 });

    } catch (err: any) {
      const isCancelled = err?.message === "Upload cancelled" || err?.code === "ERR_CANCELED";
      if (isCancelled) {
        setFiles(prev => prev.map(f => f.id === file.id ? { ...f, status: "paused" } : f));
        return;
      }

      const msg = err?.response?.data?.error || err?.message || "Upload failed";
      setFiles(prev => prev.map(f => f.id === file.id ? { ...f, status: "failed", error: msg } : f));
      toast.error(`Failed to upload ${file.file.name}: ${msg}`, { position: "top-right", autoClose: 5000 });
    }
  };

  // Pause/Resume single file
  const toggleUpload = useCallback((fileId: string) => {
    setFiles(prev => prev.map(f => {
      if (f.id !== fileId) return f;

      if (f.status === "uploading") {
        const controller = abortControllersRef.current.get(fileId);
        if (controller) controller.abort();
        activeUploadsRef.current.delete(fileId);
        return { ...f, status: "paused" as const };
      }

      if (f.status === "paused" || f.status === "failed") {
        // re-queue and mark pending
        if (!uploadQueueRef.current.includes(fileId)) uploadQueueRef.current.push(fileId);
        return { ...f, status: "pending" as const, error: undefined };
      }

      return f;
    }));

    // kick queue if currently uploading
    setTimeout(() => processUploadQueue(), 0);
  }, [processUploadQueue]);

  // Start uploads
  const startUploads = useCallback(() => {
    if (!caseId) {
      toast.error("Please select a case first", { position: "top-right" });
      return;
    }

    const hasPending = files.some(f => f.status === "pending");
    if (!hasPending) {
      toast.info("No files to upload", { position: "top-right" });
      return;
    }

    setIsUploading(true);
    toast.info("Upload started", { position: "top-right", autoClose: 1500 });
  }, [caseId, files]);

  // When isUploading becomes true, kick queue
  useEffect(() => {
    if (isUploading) processUploadQueue();
  }, [isUploading, processUploadQueue]);

  // Global progress + completion watcher
  useEffect(() => {
    if (!isUploading) return;

    const totalFiles = files.length;
    if (totalFiles === 0) return;

    const totalProgress = files.reduce((sum, f) => sum + f.progress, 0);
    setGlobalProgress(totalProgress / totalFiles);

    const allDone = files.every(f => f.status === "completed" || f.status === "failed" || f.status === "paused");
    const anyUploadingOrPending = files.some(f => f.status === "uploading" || f.status === "pending");

    if (allDone && !anyUploadingOrPending && activeUploadsRef.current.size === 0 && uploadQueueRef.current.length === 0) {
      setIsUploading(false);
      onUploadComplete();
      toast.success("Uploads finished", { position: "top-right" });
    }
  }, [files, isUploading, onUploadComplete]);

  // Cancel all uploads
  const cancelAllUploads = useCallback(() => {
    abortControllersRef.current.forEach(controller => controller.abort());
    abortControllersRef.current.clear();
    activeUploadsRef.current.clear();
    uploadQueueRef.current = [];

    setFiles(prev => prev.map(f =>
      f.status === "uploading" ? { ...f, status: "paused" as const } : f
    ));

    setIsUploading(false);
    toast.info("All uploads cancelled", { position: "top-right" });
  }, []);

  const getStatusIcon = (status: UploadFile['status']) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'failed':
        return <AlertCircle className="w-4 h-4 text-red-500" />;
      case 'uploading':
        return <Clock className="w-4 h-4 text-blue-500 animate-spin" />;
      case 'paused':
        return <Pause className="w-4 h-4 text-yellow-500" />;
      default:
        return <Clock className="w-4 h-4 text-gray-400" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload Area */}
      <div className="border-dashed border-2 border-gray-300 p-6 rounded-lg text-center">
        <div
          onDrop={handleDrop}
          onDragOver={(e) => e.preventDefault()}
          className="p-6 border border-dashed border-gray-300 rounded-lg bg-gray-50 hover:bg-gray-100 cursor-pointer transition-colors"
        >
          <UploadCloud className="w-10 h-10 mx-auto text-blue-500 mb-2" />
          <p className="text-gray-500 mb-2">Drag & drop files here</p>
          <p className="text-sm text-gray-400">Supports large files up to 80GB+</p>
        </div>

        <label className="mt-2 inline-block cursor-pointer text-blue-600 hover:text-blue-800">
          <input type="file" multiple onChange={handleFileChange} className="hidden" />
          Browse Files
        </label>
      </div>

      {/* Global Progress */}
      {isUploading && (
        <div className="bg-white rounded-lg shadow p-4">
          <div className="flex justify-between items-center mb-2">
            <h3 className="font-semibold">Overall Progress</h3>
            <span className="text-sm text-gray-500">{globalProgress.toFixed(1)}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-3">
            <div
              className="bg-blue-600 h-3 rounded-full transition-all duration-300"
              style={{ width: `${globalProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* File List */}
      {files.length > 0 && (
        <div className="bg-white rounded-lg shadow">
          <div className="p-4 border-b">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold">Upload Queue ({files.length} files)</h3>

              {!isUploading ? (
                <button
                  onClick={startUploads}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  <Play className="w-4 h-4" />
                  Start Upload
                </button>
              ) : (
                <button
                  onClick={cancelAllUploads}
                  className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                >
                  <X className="w-4 h-4" />
                  Cancel All
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-gray-200 max-h-96 overflow-y-auto">
            {files.map((file) => (
              <div key={file.id} className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    {getStatusIcon(file.status)}
                    <div>
                      <p className="font-medium text-sm">{file.file.name}</p>
                      <p className="text-xs text-gray-500">
                        {formatFileSize(file.file.size)} • {file.uploadedChunks}/{file.totalChunks} chunks
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {file.status === "uploading" && (
                      <div className="text-right text-xs text-gray-500">
                        <p>{formatFileSize(file.speed)}/s</p>
                        <p>{formatTime(file.timeRemaining)} remaining</p>
                      </div>
                    )}

                    {(file.status === "pending" || file.status === "paused" || file.status === "failed") ? (
                      <button
                        onClick={() => toggleUpload(file.id)}
                        className="p-1 text-blue-600 hover:text-blue-800"
                        title="Start/Resume"
                      >
                        <Play className="w-4 h-4" />
                      </button>
                    ) : file.status === "uploading" ? (
                      <button
                        onClick={() => toggleUpload(file.id)}
                        className="p-1 text-yellow-600 hover:text-yellow-800"
                        title="Pause"
                      >
                        <Pause className="w-4 h-4" />
                      </button>
                    ) : null}

                    <button
                      onClick={() => removeFile(file.id)}
                      className="p-1 text-red-600 hover:text-red-800"
                      title="Remove"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all duration-300 ${
                      file.status === "completed" ? "bg-green-500" :
                      file.status === "failed" ? "bg-red-500" :
                      file.status === "uploading" ? "bg-blue-500" :
                      "bg-gray-400"
                    }`}
                    style={{ width: `${file.progress}%` }}
                  />
                </div>

                {file.error && (
                  <p className="text-red-500 text-xs mt-1">{file.error}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default EnhancedFileUploader;
