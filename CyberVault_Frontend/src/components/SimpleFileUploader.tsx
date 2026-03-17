import { useState, useCallback } from "react";
import axios from "axios";
import { UploadCloud, X, CheckCircle, AlertCircle } from "lucide-react";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { API_BASE_URL } from "../config/api";

interface SimpleFileUploaderProps {
  caseId: string | undefined;
  onUploadComplete: () => void;
}

interface UploadFile {
  file: File;
  status: 'pending' | 'uploading' | 'completed' | 'failed';
  progress: number;
  error?: string;
}

const SimpleFileUploader: React.FC<SimpleFileUploaderProps> = ({ caseId, onUploadComplete }) => {
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  
  // ✅ Maximum concurrent uploads (prevents overwhelming server)
  const MAX_CONCURRENT_UPLOADS = 3;

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    // Cap at TB (index 4)
    const index = Math.min(i, 4);
    return parseFloat((bytes / Math.pow(k, index)).toFixed(2)) + ' ' + sizes[index];
  };

  const handleDrop = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const droppedFiles = Array.from(event.dataTransfer.files);
    addFiles(droppedFiles);
  }, []);

  const handleFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      const selectedFiles = Array.from(event.target.files);
      addFiles(selectedFiles);
      // Reset input
      event.target.value = '';
    }
  }, []);

  const addFiles = useCallback((newFiles: File[]) => {
    const uploadFiles: UploadFile[] = newFiles.map(file => ({
      file,
      status: 'pending',
      progress: 0,
    }));
    setFiles(prev => [...prev, ...uploadFiles]);
  }, []);

  const removeFile = useCallback((index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  }, []);

  const uploadFile = useCallback(async (uploadFileItem: UploadFile, index: number) => {
    if (!caseId) {
      toast.error("Please select a case first");
      return;
    }

    try {
      // Update status to uploading
      setFiles(prev => prev.map((f, i) => 
        i === index ? { ...f, status: 'uploading' as const, progress: 0 } : f
      ));

      const token = localStorage.getItem("access_token");
      if (!token) {
        throw new Error("No authentication token");
      }

      const formData = new FormData();
      formData.append("case_id", caseId);
      formData.append("file", uploadFileItem.file);

      await axios.post(
        `${API_BASE_URL}/files/upload/`,
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "multipart/form-data",
          },
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) {
              const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
              setFiles(prev => prev.map((f, i) => 
                i === index ? { ...f, progress } : f
              ));
            }
          },
        }
      );

      // Mark as completed
      setFiles(prev => prev.map((f, i) => 
        i === index ? { ...f, status: 'completed' as const, progress: 100 } : f
      ));

      toast.success(`${uploadFileItem.file.name} uploaded successfully!`, {
        position: "top-right",
        autoClose: 3000,
      });

      // ✅ Refresh file list immediately after each upload
      onUploadComplete();

    } catch (error: any) {
      const errorMsg = error.response?.data?.error || error.message || "Upload failed";
      setFiles(prev => prev.map((f, i) => 
        i === index ? { 
          ...f, 
          status: 'failed' as const,
          error: errorMsg
        } : f
      ));
      toast.error(`Failed to upload ${uploadFileItem.file.name}: ${errorMsg}`, {
        position: "top-right",
        autoClose: 5000,
      });
    }
  }, [caseId, onUploadComplete]);

  const startUploads = useCallback(async () => {
    if (!caseId) {
      toast.error("Please select a case first");
      return;
    }

    const pendingFiles = files.filter(f => f.status === 'pending');
    if (pendingFiles.length === 0) {
      toast.info("No files to upload");
      return;
    }

    setIsUploading(true);

    // ✅ Parallel uploads with concurrency limit
    // Process files in batches to limit concurrent uploads
    const processBatch = async (batch: typeof pendingFiles) => {
      const uploadPromises = batch.map((file) => {
        const fileIndex = files.findIndex(f => f.file === file.file && f.status === 'pending');
        if (fileIndex === -1) return Promise.resolve();
        return uploadFile(file, fileIndex);
      });
      await Promise.all(uploadPromises);
    };

    // Split pending files into batches of MAX_CONCURRENT_UPLOADS
    for (let i = 0; i < pendingFiles.length; i += MAX_CONCURRENT_UPLOADS) {
      const batch = pendingFiles.slice(i, i + MAX_CONCURRENT_UPLOADS);
      await processBatch(batch);
    }

    setIsUploading(false);
    
    // Clear completed files after 2 seconds if all are done
    setTimeout(() => {
      setFiles(prev => {
        const allCompleted = prev.every(f => f.status === 'completed' || f.status === 'failed');
        if (allCompleted) {
          return prev.filter(f => f.status !== 'completed');
        }
        return prev;
      });
    }, 2000);
  }, [caseId, files, uploadFile]);

  const getStatusIcon = (status: UploadFile['status']) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="w-5 h-5 text-green-500" />;
      case 'failed':
        return <AlertCircle className="w-5 h-5 text-red-500" />;
      case 'uploading':
        return <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />;
      default:
        return <div className="w-5 h-5 border-2 border-gray-300 rounded-full" />;
    }
  };

  return (
    <div className="space-y-4">
      {/* Upload Area */}
      <div
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-blue-400 transition-colors cursor-pointer bg-gray-50"
      >
        <UploadCloud className="w-12 h-12 mx-auto text-gray-400 mb-4" />
        <p className="text-gray-600 mb-2 font-medium">Drag & drop files here</p>
        <p className="text-sm text-gray-400 mb-4">or</p>
        <label className="inline-block px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors cursor-pointer">
          <input
            type="file"
            multiple
            onChange={handleFileChange}
            className="hidden"
            disabled={isUploading}
          />
          Browse Files
        </label>
      </div>

      {/* File List */}
      {files.length > 0 && (
        <div className="bg-white rounded-lg shadow border">
          <div className="p-4 border-b bg-gray-50">
            <div className="flex justify-between items-center">
              <h3 className="font-semibold text-gray-800">Upload Queue ({files.length} files)</h3>
              {!isUploading && (
                <button
                  onClick={startUploads}
                  disabled={!caseId}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
                >
                  Start Upload
                </button>
              )}
            </div>
          </div>

          <div className="divide-y">
            {files.map((uploadFile, index) => (
              <div key={index} className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    {getStatusIcon(uploadFile.status)}
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm text-gray-800 truncate">{uploadFile.file.name}</p>
                      <p className="text-xs text-gray-500">{formatFileSize(uploadFile.file.size)}</p>
                      {uploadFile.error && (
                        <p className="text-xs text-red-500 mt-1">{uploadFile.error}</p>
                      )}
                    </div>
                  </div>
                  
                  {uploadFile.status === 'pending' && (
                    <button
                      onClick={() => removeFile(index)}
                      className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                      title="Remove"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>

                {/* Progress Bar */}
                {(uploadFile.status === 'uploading' || uploadFile.status === 'completed') && (
                  <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                    <div
                      className={`h-2 rounded-full transition-all duration-300 ${
                        uploadFile.status === 'completed' ? 'bg-green-500' : 'bg-blue-600'
                      }`}
                      style={{ width: `${uploadFile.progress}%` }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default SimpleFileUploader;

