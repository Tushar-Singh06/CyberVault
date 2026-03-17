import React, { useState } from 'react';
import { useGlobalUpload } from '../contexts/GlobalUploadContext';
import { 
  X, 
  Play, 
  Pause, 
  CheckCircle, 
  AlertCircle, 
  Clock, 
  ChevronDown, 
  ChevronUp,
  Minimize2,
  Maximize2
} from 'lucide-react';

const GlobalUploadPanel: React.FC = () => {
  const { 
    files, 
    removeFile, 
    pauseUpload, 
    resumeUpload, 
    pauseAllUploads,
    isUploading 
  } = useGlobalUpload();

  const [isExpanded, setIsExpanded] = useState(true);
  const [isMinimized, setIsMinimized] = useState(false);

  // Filter only active uploads (not completed)
  const activeFiles = files.filter(f => f.status !== 'completed');
  
  if (activeFiles.length === 0) return null;

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatTime = (seconds: number): string => {
    if (seconds === Infinity || isNaN(seconds)) return '∞';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    } else if (minutes > 0) {
      return `${minutes}m ${secs}s`;
    } else {
      return `${secs}s`;
    }
  };

  const getStatusIcon = (status: string) => {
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

  const totalProgress = activeFiles.reduce((sum, f) => sum + f.progress, 0) / activeFiles.length;

  return (
    <div className="fixed bottom-4 right-4 w-96 bg-white rounded-lg shadow-2xl border border-gray-200 z-50">
      {/* Header */}
      <div className="bg-blue-600 text-white px-4 py-3 rounded-t-lg flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Clock className="w-5 h-5" />
          <span className="font-semibold">Uploads ({activeFiles.length})</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1 hover:bg-blue-700 rounded transition-colors"
            title={isExpanded ? "Collapse" : "Expand"}
          >
            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setIsMinimized(!isMinimized)}
            className="p-1 hover:bg-blue-700 rounded transition-colors"
            title={isMinimized ? "Maximize" : "Minimize"}
          >
            {isMinimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {!isMinimized && (
        <>
          {/* Overall Progress */}
          <div className="px-4 py-3 border-b bg-gray-50">
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm font-medium text-gray-700">Overall Progress</span>
              <span className="text-sm text-gray-600">{totalProgress.toFixed(1)}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${totalProgress}%` }}
              />
            </div>
          </div>

          {/* File List */}
          {isExpanded && (
            <div className="max-h-96 overflow-y-auto divide-y">
              {activeFiles.map((file) => (
                <div key={file.id} className="px-4 py-3 hover:bg-gray-50 transition-colors">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-start gap-2 flex-1 min-w-0">
                      {getStatusIcon(file.status)}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate" title={file.file.name}>
                          {file.file.name}
                        </p>
                        <p className="text-xs text-gray-500">
                          {file.caseName} • {formatFileSize(file.file.size)}
                        </p>
                        {file.status === 'uploading' && (
                          <p className="text-xs text-blue-600">
                            {formatFileSize(file.speed)}/s • {formatTime(file.timeRemaining)} left
                          </p>
                        )}
                        {file.error && (
                          <p className="text-xs text-red-500 mt-1">{file.error}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 ml-2">
                      {file.status === 'pending' || file.status === 'paused' ? (
                        <button
                          onClick={() => resumeUpload(file.id)}
                          className="p-1 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          title="Resume"
                        >
                          <Play className="w-4 h-4" />
                        </button>
                      ) : file.status === 'uploading' ? (
                        <button
                          onClick={() => pauseUpload(file.id)}
                          className="p-1 text-yellow-600 hover:bg-yellow-50 rounded transition-colors"
                          title="Pause"
                        >
                          <Pause className="w-4 h-4" />
                        </button>
                      ) : null}
                      
                      <button
                        onClick={() => removeFile(file.id)}
                        className="p-1 text-red-600 hover:bg-red-50 rounded transition-colors"
                        title="Remove"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full bg-gray-200 rounded-full h-1.5">
                    <div
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        file.status === 'completed' ? 'bg-green-500' :
                        file.status === 'failed' ? 'bg-red-500' :
                        file.status === 'uploading' ? 'bg-blue-500' :
                        'bg-gray-400'
                      }`}
                      style={{ width: `${file.progress}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Footer Actions */}
          {isExpanded && isUploading && (
            <div className="px-4 py-3 border-t bg-gray-50">
              <button
                onClick={() => pauseAllUploads()}
                className="w-full px-3 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors text-sm font-medium"
              >
                Pause All Uploads
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default GlobalUploadPanel;