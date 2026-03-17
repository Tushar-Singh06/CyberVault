 import { useEffect, useState } from "react";
import axios from "axios";
import { FileText, UploadCloud, Download, Filter, Trash2, RefreshCw, Folder, Server } from "lucide-react";
import { toast } from "react-toastify";
import { API_BASE_URL } from "../config/api";

type MiscellaneousFile = {
  id: number;
  workstation_id: number;
  name: string;
  file_path: string;
  size: number;
  file_type: string;
  created_at: string;
};

// ✅ Format file size utility function
const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const index = Math.min(i, 4);
  return parseFloat((bytes / Math.pow(k, index)).toFixed(2)) + ' ' + sizes[index];
};

const Miscellaneous = () => {
  const [files, setFiles] = useState<MiscellaneousFile[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [workstationId, setWorkstationId] = useState<string>("");
  const [filterWorkstationId, setFilterWorkstationId] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const authHeaders = () => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      toast.error("Unauthorized: Please log in.");
      return null;
    }
    return { Authorization: `Bearer ${token}` };
  };

  const fetchFiles = async () => {
    try {
      setLoading(true);
      const headers = authHeaders();
      if (!headers) return;

      const params: any = {};
      if (filterWorkstationId) params.workstation_id = filterWorkstationId;
      const res = await axios.get(`${API_BASE_URL}/miscellaneous/files/`, { headers, params });
      setFiles(res.data);
    } catch (e: any) {
      toast.error("Failed to load miscellaneous files");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFiles();
  }, [filterWorkstationId]);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const droppedFiles = Array.from(e.dataTransfer.files);
    setSelectedFiles(prev => [...prev, ...droppedFiles]);
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const selected = Array.from(e.target.files);
    setSelectedFiles(prev => [...prev, ...selected]);
  };

  const removeFile = (idx: number) => setSelectedFiles(prev => prev.filter((_, i) => i !== idx));

  const upload = async () => {
    if (selectedFiles.length === 0) {
      toast.error("Please select at least one file to upload");
      return;
    }
    
    if (!workstationId || workstationId.trim() === "") {
      toast.error("Please enter a workstation ID");
      return;
    }

    const workstationIdNum = parseInt(workstationId);
    if (isNaN(workstationIdNum) || workstationIdNum <= 0) {
      toast.error("Workstation ID must be a positive number");
      return;
    }

    setUploading(true);
    try {
      const headers = authHeaders();
      if (!headers) return;

      const formData = new FormData();
      selectedFiles.forEach(f => formData.append("files", f));
      formData.append("workstation_id", workstationId);

      await axios.post(`${API_BASE_URL}/miscellaneous/files/upload/`, formData, {
        headers: { ...headers, "Content-Type": "multipart/form-data" },
      });
      toast.success("Files uploaded successfully!");
      setSelectedFiles([]);
      setWorkstationId("");
      await fetchFiles();
    } catch (e: any) {
      toast.error(e.response?.data?.error || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const syncFiles = async () => {
    try {
      setSyncing(true);
      const headers = authHeaders();
      if (!headers) return;

      const res = await axios.post(`${API_BASE_URL}/miscellaneous/files/sync/`, {}, { headers });
      toast.success(`Sync completed! ${res.data.files_added} added, ${res.data.files_removed} removed.`, {
        position: "top-right",
        autoClose: 3000,
      });
      await fetchFiles();
    } catch (e: any) {
      toast.error(e.response?.data?.error || "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const download = async (f: MiscellaneousFile) => {
    try {
      const headers = authHeaders();
      if (!headers) return;

      const res = await axios.get(`${API_BASE_URL}/miscellaneous/files/${f.id}/download/`, {
        headers,
        responseType: "blob"
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", f.name);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("Download started", { position: "top-right", autoClose: 2000 });
    } catch {
      toast.error("Download failed");
    }
  };

  const deleteFile = async (file: MiscellaneousFile) => {
    if (!window.confirm(`Are you sure you want to delete "${file.name}"? This will permanently remove it from NAS and the database.`)) {
      return;
    }

    try {
      const headers = authHeaders();
      if (!headers) return;

      await axios.delete(`${API_BASE_URL}/miscellaneous/files/${file.id}/delete/`, { headers });
      toast.success(`"${file.name}" deleted successfully.`, {
        position: "top-right",
        autoClose: 3000,
      });
      await fetchFiles();
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || err.message || "Failed to delete file";
      toast.error(`Failed to delete file: ${errorMsg}`, {
        position: "top-right",
        autoClose: 5000,
      });
    }
  };

  return (
    <div className="p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex justify-between items-center mb-4">
            <h1 className="text-3xl font-bold text-gray-900">Miscellaneous Files</h1>
            <button
              onClick={syncFiles}
              disabled={syncing}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync with NAS'}
            </button>
          </div>
          <p className="text-gray-600">Manage and upload files organized by workstation ID</p>
        </div>

        {/* Upload Section */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
          <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
            <UploadCloud className="w-5 h-5 text-blue-600" />
            Upload Files
          </h2>
          
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">Workstation ID *</label>
            <div className="flex items-center gap-2">
              <Server className="w-5 h-5 text-gray-400" />
              <input
                type="number"
                min="1"
                value={workstationId}
                onChange={e => setWorkstationId(e.target.value)}
                placeholder="Enter workstation ID (e.g., 1, 2, 3...)"
                className="w-full md:w-64 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>
            <p className="text-xs text-gray-500 mt-1">Files will be stored under miscellaneous/{workstationId}/</p>
          </div>

          {/* File Upload Area */}
          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-blue-400 transition-colors cursor-pointer bg-gray-50 mb-4"
          >
            <UploadCloud className="w-12 h-12 mx-auto text-gray-400 mb-4" />
            <p className="text-gray-600 mb-2 font-medium">Drag & drop files here</p>
            <p className="text-sm text-gray-400 mb-4">or</p>
            <label className="inline-block px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors cursor-pointer">
              <input
                type="file"
                multiple
                onChange={onFileChange}
                className="hidden"
                disabled={uploading}
              />
              Browse Files
            </label>
          </div>

          {/* File List */}
          {selectedFiles.length > 0 && (
            <div className="bg-gray-50 rounded-lg p-4 mb-4">
              <h3 className="font-semibold mb-3 text-sm text-gray-700">Selected Files ({selectedFiles.length})</h3>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {selectedFiles.map((f, i) => (
                  <div key={i} className="flex items-center justify-between p-2 bg-white rounded border border-gray-200">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <FileText className="w-4 h-4 text-blue-500 flex-shrink-0" />
                      <span className="text-sm text-gray-800 truncate">{f.name}</span>
                      <span className="text-xs text-gray-500 flex-shrink-0">({formatFileSize(f.size)})</span>
                    </div>
                    <button
                      onClick={() => removeFile(i)}
                      className="p-1 text-red-600 hover:text-red-800 hover:bg-red-50 rounded transition-colors"
                      title="Remove"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            onClick={upload}
            disabled={uploading || selectedFiles.length === 0 || !workstationId}
            className="w-full md:w-auto px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {uploading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <UploadCloud className="w-4 h-4" />
                Upload Files
              </>
            )}
          </button>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <Filter className="w-5 h-5 text-blue-600" />
            Filter Files
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Workstation ID</label>
              <input
                type="number"
                placeholder="e.g., 1, 2, 3..."
                min="1"
                value={filterWorkstationId}
                onChange={e => setFilterWorkstationId(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>
        </div>

        {/* Files List */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-600" />
            Files ({files.length})
          </h2>
          {loading ? (
            <div className="text-center py-8">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto text-gray-400 mb-2" />
              <p className="text-gray-500">Loading files...</p>
            </div>
          ) : files.length === 0 ? (
            <div className="text-center py-12">
              <Folder className="w-12 h-12 mx-auto text-gray-300 mb-4" />
              <p className="text-gray-500 text-lg">No files found.</p>
              <p className="text-gray-400 text-sm mt-2">Upload files or adjust filters to see results.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Name</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Workstation ID</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Type</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Size</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Uploaded</th>
                    <th className="px-6 py-3 text-right text-xs font-semibold text-gray-700 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {files.map(f => (
                    <tr key={f.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-blue-500" />
                          <span className="font-medium text-gray-900">{f.name}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-800">
                          {f.workstation_id}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {f.file_type || 'Unknown'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {formatFileSize(f.size)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {new Date(f.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => download(f)}
                            className="px-3 py-1.5 text-sm text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded transition-colors flex items-center gap-1"
                            title="Download file"
                          >
                            <Download className="w-4 h-4" />
                            Download
                          </button>
                          <button
                            onClick={() => deleteFile(f)}
                            className="px-3 py-1.5 text-sm text-red-600 hover:text-red-800 hover:bg-red-50 rounded transition-colors flex items-center gap-1"
                            title="Delete file"
                          >
                            <Trash2 className="w-4 h-4" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Miscellaneous;

