import { useEffect, useState } from "react";
import axios from "axios";
import { Calendar, FileText, UploadCloud, Download, Filter, Trash2, RefreshCw, Folder } from "lucide-react";
import { toast } from "react-toastify";
import { API_BASE_URL } from "../config/api";

type Report = {
  id: number;
  title: string;
  report_type: "daily" | "special";
  report_date: string;
  year: number;
  month: number;
  file_path: string;
  size: number;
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

const OsintReports = () => {
  const [reports, setReports] = useState<Report[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [uploadMode, setUploadMode] = useState<"daily" | "monthly">("daily");
  const [reportType, setReportType] = useState<"daily" | "special">("daily");
  const [reportDate, setReportDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [startDate, setStartDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [filterYear, setFilterYear] = useState<string>("");
  const [filterMonth, setFilterMonth] = useState<string>("");
  const [filterType, setFilterType] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const authHeaders = () => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      toast.error("Unauthorized: Please log in.");
      return null;
    }
    return { Authorization: `Bearer ${token}` };
  };

  const fetchReports = async () => {
    try {
      setLoading(true);
      const headers = authHeaders();
      if (!headers) return;

      const params: any = {};
      if (filterYear) params.year = filterYear;
      if (filterMonth) params.month = filterMonth;
      if (filterType) params.type = filterType;
      const res = await axios.get(`${API_BASE_URL}/osint/reports/`, { headers, params });
      setReports(res.data);
    } catch (e: any) {
      toast.error("Failed to load OSINT reports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [filterYear, filterMonth, filterType]);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const droppedFiles = Array.from(e.dataTransfer.files).filter(f => f.name.toLowerCase().endsWith(".pdf"));
    if (uploadMode === "daily") {
      // Daily mode: only allow single file
      setFiles(droppedFiles.slice(0, 1));
    } else {
      // Monthly mode: allow multiple files
      setFiles(prev => [...prev, ...droppedFiles]);
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const selected = Array.from(e.target.files).filter(f => f.name.toLowerCase().endsWith(".pdf"));
    if (uploadMode === "daily") {
      // Daily mode: only allow single file
      setFiles(selected.slice(0, 1));
    } else {
      // Monthly mode: allow multiple files
      setFiles(prev => [...prev, ...selected]);
    }
  };

  const removeFile = (idx: number) => setFiles(prev => prev.filter((_, i) => i !== idx));

  const upload = async () => {
    if (files.length === 0) return;
    
    // Validate dates for monthly mode
    if (uploadMode === "monthly") {
      if (!startDate || !endDate) {
        toast.error("Please select both start and end dates for monthly upload");
        return;
      }
      if (new Date(startDate) > new Date(endDate)) {
        toast.error("Start date must be before or equal to end date");
        return;
      }
      const daysDiff = Math.ceil((new Date(endDate).getTime() - new Date(startDate).getTime()) / (1000 * 60 * 60 * 24)) + 1;
      if (files.length > daysDiff) {
        toast.error(`You have ${files.length} files but only ${daysDiff} days in the selected range. Please adjust the date range or reduce the number of files.`);
        return;
      }
    } else {
      // Daily mode validation
      if (!reportDate) {
        toast.error("Please select a date for daily upload");
        return;
      }
      if (files.length > 1) {
        toast.error("Daily upload mode allows only one file");
        return;
      }
    }
    
    setUploading(true);
    try {
      const headers = authHeaders();
      if (!headers) return;

      const formData = new FormData();
      files.forEach(f => formData.append("files", f));
      formData.append("report_type", reportType);
      formData.append("upload_mode", uploadMode);
      
      if (uploadMode === "daily") {
        formData.append("report_date", reportDate);
      } else {
        formData.append("start_date", startDate);
        formData.append("end_date", endDate);
      }

      await axios.post(`${API_BASE_URL}/osint/reports/upload/`, formData, {
        headers: { ...headers, "Content-Type": "multipart/form-data" },
      });
      toast.success("Reports uploaded successfully!");
      setFiles([]);
      await fetchReports();
    } catch (e: any) {
      toast.error(e.response?.data?.error || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const syncReports = async () => {
    try {
      setSyncing(true);
      const headers = authHeaders();
      if (!headers) return;

      const res = await axios.post(`${API_BASE_URL}/osint/reports/sync/`, {}, { headers });
      toast.success(`Sync completed! ${res.data.files_added} added, ${res.data.files_removed} removed.`, {
        position: "top-right",
        autoClose: 3000,
      });
      await fetchReports();
    } catch (e: any) {
      toast.error(e.response?.data?.error || "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const download = async (r: Report) => {
    try {
      const headers = authHeaders();
      if (!headers) return;

      const res = await axios.get(`${API_BASE_URL}/osint/reports/${r.id}/download/`, {
        headers,
        responseType: "blob"
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `${r.title}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("Download started", { position: "top-right", autoClose: 2000 });
    } catch {
      toast.error("Download failed");
    }
  };

  const deleteReport = async (report: Report) => {
    if (!window.confirm(`Are you sure you want to delete "${report.title}"? This will permanently remove it from NAS and the database.`)) {
      return;
    }

    try {
      const headers = authHeaders();
      if (!headers) return;

      await axios.delete(`${API_BASE_URL}/osint/reports/${report.id}/delete/`, { headers });
      toast.success(`"${report.title}" deleted successfully.`, {
        position: "top-right",
        autoClose: 3000,
      });
      await fetchReports();
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || err.message || "Failed to delete report";
      toast.error(`Failed to delete report: ${errorMsg}`, {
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
            <h1 className="text-3xl font-bold text-gray-900">OSINT Reports</h1>
            <button
              onClick={syncReports}
              disabled={syncing}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync with NAS'}
            </button>
          </div>
          <p className="text-gray-600">Manage and upload OSINT team reports</p>
        </div>

        {/* Upload Section */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
          <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
            <UploadCloud className="w-5 h-5 text-blue-600" />
            Upload Reports (PDF Only)
          </h2>
          
          {/* Upload Mode Selector */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">Upload Mode</label>
            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => {
                  setUploadMode("daily");
                  setFiles([]);
                }}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                  uploadMode === "daily"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                Daily Upload
              </button>
              <button
                type="button"
                onClick={() => {
                  setUploadMode("monthly");
                  setFiles([]);
                }}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                  uploadMode === "monthly"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                Monthly Bulk Upload
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              {uploadMode === "daily" 
                ? "Upload a single PDF report for a specific date"
                : "Upload multiple PDF reports for a date range (files will be assigned dates sequentially)"}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Report Type</label>
              <select
                value={reportType}
                onChange={e => setReportType(e.target.value as any)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="daily">Daily</option>
                <option value="special">Special</option>
              </select>
            </div>
            
            {uploadMode === "daily" ? (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Report Date *</label>
                <div className="flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-gray-400" />
                  <input
                    type="date"
                    value={reportDate}
                    onChange={e => setReportDate(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Start Date *</label>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-gray-400" />
                    <input
                      type="date"
                      value={startDate}
                      onChange={e => setStartDate(e.target.value)}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">End Date *</label>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-gray-400" />
                    <input
                      type="date"
                      value={endDate}
                      onChange={e => setEndDate(e.target.value)}
                      min={startDate}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      required
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* File Upload Area */}
          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-blue-400 transition-colors cursor-pointer bg-gray-50 mb-4"
          >
            <UploadCloud className="w-12 h-12 mx-auto text-gray-400 mb-4" />
            <p className="text-gray-600 mb-2 font-medium">
              {uploadMode === "daily" 
                ? "Drag & drop a single PDF file here"
                : "Drag & drop multiple PDF files here"}
            </p>
            <p className="text-sm text-gray-400 mb-4">or</p>
            <label className="inline-block px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors cursor-pointer">
              <input
                type="file"
                multiple={uploadMode === "monthly"}
                accept="application/pdf"
                onChange={onFileChange}
                className="hidden"
                disabled={uploading}
              />
              Browse Files
            </label>
            {uploadMode === "monthly" && files.length > 0 && (
              <p className="text-xs text-gray-500 mt-3">
                {files.length} file(s) selected. Files will be assigned dates from {startDate} to {endDate} sequentially.
              </p>
            )}
          </div>

          {/* File List */}
          {files.length > 0 && (
            <div className="bg-gray-50 rounded-lg p-4 mb-4">
              <h3 className="font-semibold mb-3 text-sm text-gray-700">Selected Files ({files.length})</h3>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {files.map((f, i) => (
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
            disabled={uploading || files.length === 0}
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
                Upload Reports
              </>
            )}
          </button>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <Filter className="w-5 h-5 text-blue-600" />
            Filter Reports
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Year</label>
              <input
                type="number"
                placeholder="e.g., 2025"
                value={filterYear}
                onChange={e => setFilterYear(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Month</label>
              <input
                type="number"
                placeholder="1-12"
                min="1"
                max="12"
                value={filterMonth}
                onChange={e => setFilterMonth(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Type</label>
              <select
                value={filterType}
                onChange={e => setFilterType(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">All Types</option>
                <option value="daily">Daily</option>
                <option value="special">Special</option>
              </select>
            </div>
          </div>
        </div>

        {/* Reports List */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-600" />
            Reports ({reports.length})
          </h2>
          {loading ? (
            <div className="text-center py-8">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto text-gray-400 mb-2" />
              <p className="text-gray-500">Loading reports...</p>
            </div>
          ) : reports.length === 0 ? (
            <div className="text-center py-12">
              <Folder className="w-12 h-12 mx-auto text-gray-300 mb-4" />
              <p className="text-gray-500 text-lg">No reports found.</p>
              <p className="text-gray-400 text-sm mt-2">Upload reports or adjust filters to see results.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Title</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Type</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Date</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Folder</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">Size</th>
                    <th className="px-6 py-3 text-right text-xs font-semibold text-gray-700 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {reports.map(r => (
                    <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-blue-500" />
                          <span className="font-medium text-gray-900">{r.title}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                          r.report_type === 'daily' 
                            ? 'bg-blue-100 text-blue-800' 
                            : 'bg-purple-100 text-purple-800'
                        }`}>
                          {r.report_type.charAt(0).toUpperCase() + r.report_type.slice(1)}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {new Date(r.report_date).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {r.year}/{String(r.month).padStart(2, '0')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {formatFileSize(r.size)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => download(r)}
                            className="px-3 py-1.5 text-sm text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded transition-colors flex items-center gap-1"
                            title="Download report"
                          >
                            <Download className="w-4 h-4" />
                            Download
                          </button>
                          <button
                            onClick={() => deleteReport(r)}
                            className="px-3 py-1.5 text-sm text-red-600 hover:text-red-800 hover:bg-red-50 rounded transition-colors flex items-center gap-1"
                            title="Delete report"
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

export default OsintReports;
