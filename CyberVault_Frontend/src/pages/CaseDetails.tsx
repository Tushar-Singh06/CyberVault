// import { useState, useEffect, useMemo } from "react";
// import { useParams, useNavigate } from "react-router-dom";
// import {
//   ArrowLeft,
//   FileText,
//   Calendar,
//   MapPin,
//   Clock,
//   Folder,
//   Trash2,
//   Upload
// } from "lucide-react";
// import axios from "axios";
// import SimpleFileUploader from "../components/SimpleFileUploader";
// import { toast } from "react-toastify";
// import "react-toastify/dist/ReactToastify.css";
// import { API_BASE_URL } from "../config/api";

// // ✅ OPTIONAL: only keep if you really have GlobalUploadContext in your project
// import { useGlobalUpload } from "../contexts/GlobalUploadContext";

// // ✅ Format file size utility function
// const formatFileSize = (bytes: number): string => {
//   if (bytes === 0) return "0 Bytes";
//   const k = 1024;
//   const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
//   const i = Math.floor(Math.log(bytes) / Math.log(k));
//   const index = Math.min(i, 4);
//   return parseFloat((bytes / Math.pow(k, index)).toFixed(2)) + " " + sizes[index];
// };

// const CaseDetails = () => {
//   const { id } = useParams();
//   const navigate = useNavigate();

//   const [caseData, setCaseData] = useState<any | null>(null);
//   const [files, setFiles] = useState<any[]>([]);
//   const [loading, setLoading] = useState<boolean>(true);
//   const [error, setError] = useState<string | null>(null);

//   const [downloadProgress, setDownloadProgress] = useState<Record<number, number>>({});
//   const [downloading, setDownloading] = useState<Record<number, boolean>>({});

//   // ✅ OPTIONAL: Global upload context (remove if not available in your project)
//   const { getActiveUploadsCount, getCaseUploads } = useGlobalUpload();
//   const activeUploadsCount = getActiveUploadsCount(id);
//   const caseUploads = getCaseUploads(id || "");

//   const uploadStats = useMemo(() => {
//     const completed = caseUploads.filter((f: any) => f.status === "completed").length;
//     const failed = caseUploads.filter((f: any) => f.status === "failed").length;
//     const inQueue = caseUploads.filter(
//       (f: any) => f.status === "uploading" || f.status === "pending" || f.status === "paused"
//     ).length;

//     return { completed, failed, inQueue };
//   }, [caseUploads]);

//   // ✅ Get Auth Token
//   const getAuthHeaders = () => {
//     const token = localStorage.getItem("access_token");
//     if (!token) {
//       toast.error("Unauthorized: Please log in.");
//       return null;
//     }
//     return { Authorization: `Bearer ${token}` };
//   };

//   // ✅ Fetch case details
//   const fetchCaseDetails = async () => {
//     try {
//       setLoading(true);
//       setError(null);

//       const headers = getAuthHeaders();
//       if (!headers) return;

//       const response = await axios.get(`${API_BASE_URL}/cases/${id}/`, { headers });
//       setCaseData(response.data);

//       // if backend returns files inside case response
//       if (response.data?.files && Array.isArray(response.data.files)) {
//         setFiles(response.data.files);
//       }
//     } catch (err) {
//       setError("Failed to fetch case details. Please try again.");
//     } finally {
//       setLoading(false);
//     }
//   };

//   // ✅ Fetch files related to the selected case
//   const fetchFiles = async () => {
//     try {
//       const headers = getAuthHeaders();
//       if (!headers) return;

//       const url = `${API_BASE_URL}/files/?case_id=${id}`;
//       const response = await axios.get(url, { headers });

//       const filesData = Array.isArray(response.data)
//         ? response.data
//         : response.data?.results || [];

//       setFiles(filesData);
//     } catch (err: any) {
//       console.error("Failed to load files:", err);
//       toast.error("Failed to load files.", { position: "top-right", autoClose: 3000 });
//       setFiles([]);
//     }
//   };

//   // ✅ Sync with NAS & Fetch Updated Files
//   const syncWithNas = async () => {
//     try {
//       const headers = getAuthHeaders();
//       if (!headers) return;

//       await axios.post(
//         `${API_BASE_URL}/cases/sync/`,
//         {
//           sync_type: "incremental",
//           case_id: id,
//           hours: 24,
//         },
//         { headers }
//       );

//       await fetchFiles();
//       toast.success("Sync completed! Files updated.", {
//         position: "top-right",
//         autoClose: 3000,
//       });
//     } catch (err) {
//       toast.error("Failed to sync. Try again.", {
//         position: "top-right",
//         autoClose: 3000,
//       });
//     }
//   };

//   // ✅ Handle upload complete - refresh file list
//   const handleUploadComplete = async () => {
//     await new Promise((resolve) => setTimeout(resolve, 500));
//     await fetchFiles();
//   };

//   // ✅ Delete file from storage and database
//   const handleDeleteFile = async (fileId: number, fileName: string) => {
//     if (
//       !window.confirm(
//         `Are you sure you want to delete "${fileName}"? This will permanently remove it from storage and the database.`
//       )
//     ) {
//       return;
//     }

//     try {
//       const headers = getAuthHeaders();
//       if (!headers) return;

//       await axios.delete(`${API_BASE_URL}/files/${fileId}/`, { headers });

//       toast.success(`"${fileName}" deleted successfully.`, {
//         position: "top-right",
//         autoClose: 3000,
//       });

//       await fetchFiles();
//     } catch (err: any) {
//       const errorMsg = err.response?.data?.error || err.message || "Failed to delete file";
//       toast.error(`Failed to delete file: ${errorMsg}`, {
//         position: "top-right",
//         autoClose: 5000,
//       });
//     }
//   };

//   // ✅ Download file
//   // const handleDownload = async (file: any) => {
//   //   const headers = getAuthHeaders();
//   //   if (!headers) return;

//   //   try {
//   //     const response = await axios.get(`${API_BASE_URL}/files/${file.id}/download/`, {
//   //       headers,
//   //       responseType: "blob",
//   //     });

//   //     const url = window.URL.createObjectURL(new Blob([response.data]));
//   //     const link = document.createElement("a");
//   //     link.href = url;
//   //     link.setAttribute("download", file.name);
//   //     document.body.appendChild(link);
//   //     link.click();
//   //     document.body.removeChild(link);
//   //   } catch (err) {
//   //     toast.error("Failed to download the file.", { position: "top-right", autoClose: 3000 });
//   //   }
//   // };
//   const handleDownload = async (file: any) => {
//     const headers = getAuthHeaders();
//     if (!headers) return;

//     const fileId = Number(file.id);

//     try {
//       setDownloading((p) => ({ ...p, [fileId]: true }));
//       setDownloadProgress((p) => ({ ...p, [fileId]: 0 }));

//       const response = await axios.get(`${API_BASE_URL}/files/${fileId}/download/`, {
//         headers,
//         responseType: "blob",

//         onDownloadProgress: (progressEvent) => {
//           // total is only available if server sends Content-Length
//           const total = progressEvent.total;

//           if (total && total > 0) {
//             const percent = Math.round((progressEvent.loaded * 100) / total);
//             setDownloadProgress((p) => ({ ...p, [fileId]: Math.min(100, percent) }));
//           } else {
//             // If total is missing, show an "indeterminate" style in UI (see below)
//             setDownloadProgress((p) => ({ ...p, [fileId]: -1 }));
//           }
//         },
//       });

//       const blob = new Blob([response.data]);
//       const url = window.URL.createObjectURL(blob);

//       const link = document.createElement("a");
//       link.href = url;
//       link.download = file.name || `file_${fileId}`;
//       document.body.appendChild(link);
//       link.click();
//       link.remove();

//       window.URL.revokeObjectURL(url);

//       setDownloadProgress((p) => ({ ...p, [fileId]: 100 }));
//     } catch (err) {
//       toast.error("Failed to download the file.", { position: "top-right", autoClose: 3000 });
//     } finally {
//       // small delay so user can see 100% before it disappears
//       setTimeout(() => {
//         setDownloading((p) => {
//           const copy = { ...p };
//           delete copy[fileId];
//           return copy;
//         });
//         setDownloadProgress((p) => {
//           const copy = { ...p };
//           delete copy[fileId];
//           return copy;
//         });
//       }, 600);
//     }
//   };

//   // ✅ Load data on page load
//   useEffect(() => {
//     if (!id) return;

//     const loadData = async () => {
//       await fetchCaseDetails();
//       await syncWithNas(); // keep if you still want sync feature
//       await fetchFiles();
//     };

//     loadData();
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [id]);

//   return (
//     <div className="p-8">
//       <button
//         onClick={() => navigate("/cases")}
//         className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-6"
//       >
//         <ArrowLeft className="w-5 h-5" />
//         Back to Cases
//       </button>

//       {loading && <p className="text-gray-500">Loading case details...</p>}
//       {error && <p className="text-red-600">{error}</p>}

//       {!loading && !error && caseData && (
//         <div className="bg-white rounded-lg shadow">
//           {/* Header */}
//           <div className="p-6 border-b">
//             <div className="flex items-start justify-between gap-4">
//               <div className="flex-1">
//                 <div className="flex items-center gap-3">
//                   <h1 className="text-2xl font-bold mb-1">{caseData.case_name}</h1>

//                   {/* ✅ OPTIONAL: Active Upload badge */}
//                   {activeUploadsCount > 0 && (
//                     <span className="flex items-center gap-1 px-3 py-1 bg-blue-600 text-white text-sm rounded-full">
//                       <Upload className="w-4 h-4 animate-pulse" />
//                       {activeUploadsCount} uploading
//                     </span>
//                   )}
//                 </div>

//                 <p className="text-gray-600">{caseData.description}</p>

//                 {/* ✅ OPTIONAL: Upload stats */}
//                 {caseUploads.length > 0 && (
//                   <div className="mt-3 flex gap-4 text-sm">
//                     <div className="flex items-center gap-2">
//                       <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
//                       <span className="text-gray-600">{uploadStats.inQueue} in queue</span>
//                     </div>
//                     <div className="flex items-center gap-2">
//                       <div className="w-2 h-2 bg-green-500 rounded-full"></div>
//                       <span className="text-gray-600">{uploadStats.completed} completed</span>
//                     </div>
//                     {uploadStats.failed > 0 && (
//                       <div className="flex items-center gap-2">
//                         <div className="w-2 h-2 bg-red-500 rounded-full"></div>
//                         <span className="text-gray-600">{uploadStats.failed} failed</span>
//                       </div>
//                     )}
//                   </div>
//                 )}
//               </div>

//               {/* Optional Sync Button */}
//               <button
//                 onClick={syncWithNas}
//                 className="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors text-sm"
//                 title="Sync and refresh file list"
//               >
//                 Sync
//               </button>
//             </div>
//           </div>

//           <div className="p-6">
//             {/* Case Information */}
//             <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
//               <div className="space-y-4">
//                 <h2 className="text-lg font-semibold">Case Information</h2>
//                 <div className="space-y-3">
//                   <div className="flex items-center gap-3">
//                     <Calendar className="w-5 h-5 text-gray-400" />
//                     <div>
//                       <p className="text-sm text-gray-500">Receipt Date</p>
//                       <p className="font-medium">
//                         {caseData.receipt_date ? new Date(caseData.receipt_date).toLocaleDateString() : "—"}
//                       </p>
//                     </div>
//                   </div>

//                   <div className="flex items-center gap-3">
//                     <FileText className="w-5 h-5 text-gray-400" />
//                     <div>
//                       <p className="text-sm text-gray-500">FIR/DDR Number</p>
//                       <p className="font-medium">{caseData.fir_number || "—"}</p>
//                     </div>
//                   </div>

//                   <div className="flex items-center gap-3">
//                     <Clock className="w-5 h-5 text-gray-400" />
//                     <div>
//                       <p className="text-sm text-gray-500">FIR/DDR Date</p>
//                       <p className="font-medium">
//                         {caseData.fir_date ? new Date(caseData.fir_date).toLocaleDateString() : "—"}
//                       </p>
//                     </div>
//                   </div>

//                   <div className="flex items-center gap-3">
//                     <MapPin className="w-5 h-5 text-gray-400" />
//                     <div>
//                       <p className="text-sm text-gray-500">Police Station</p>
//                       <p className="font-medium">{caseData.police_station || "—"}</p>
//                     </div>
//                   </div>
//                 </div>
//               </div>
//             </div>

//             {/* File Upload Component */}
//             <div className="mb-8">
//               <SimpleFileUploader caseId={id} onUploadComplete={handleUploadComplete} />
//             </div>

//             {/* Files List */}
//             {/* <div className="mt-8">
//               <h2 className="text-lg font-semibold mb-4">Files ({files.length})</h2>

//               {files.length > 0 ? (
//                 <div className="space-y-3">
//                   {files.map((file, index) => (
//                     <div
//                       key={file.id || index}
//                       className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
//                     >
//                       <div className="flex items-center gap-3 flex-1 min-w-0">
//                         <Folder className="w-5 h-5 text-blue-500 flex-shrink-0" />
//                         <div className="min-w-0 flex-1">
//                           <p className="font-medium truncate">{file.name}</p>
//                           <p className="text-sm text-gray-500 truncate">{file.file_path}</p>
//                         </div>
//                       </div>

//                       <span className="text-sm text-gray-500 mx-4 flex-shrink-0">
//                         {formatFileSize(file.size || 0)}
//                       </span>

//                       <div className="flex items-center gap-2 flex-shrink-0">
//                         <button
//                           onClick={() => handleDownload(file)}
//                           className="px-3 py-1.5 text-sm text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded transition-colors"
//                           title="Download file"
//                         >
//                           Download
//                         </button>

//                         <button
//                           onClick={() => handleDeleteFile(file.id, file.name)}
//                           className="px-3 py-1.5 text-sm text-red-600 hover:text-red-800 hover:bg-red-50 rounded transition-colors flex items-center gap-1"
//                           title="Delete file"
//                         >
//                           <Trash2 className="w-4 h-4" />
//                           Delete
//                         </button>
//                       </div>
//                     </div>
//                   ))}
//                 </div>
//               ) : (
//                 <p className="text-gray-500">No files uploaded for this case.</p>
//               )}
//             </div> */}
//             <div className="mt-8">
//               <h2 className="text-lg font-semibold mb-4">
//                 Files ({files.length})
//               </h2>

//               {files.length > 0 ? (
//                 <div className="space-y-3">
//                   {files.map((file, index) => {
//                     const fileId = Number(file.id);
//                     const isDownloading = !!downloading[fileId];
//                     const progress = downloadProgress[fileId]; // 0–100 or -1

//                     return (
//                       <div
//                         key={file.id || index}
//                         className="p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
//                       >
//                         {/* TOP ROW */}
//                         <div className="flex items-center justify-between">
//                           <div className="flex items-center gap-3 flex-1 min-w-0">
//                             <Folder className="w-5 h-5 text-blue-500 flex-shrink-0" />
//                             <div className="min-w-0 flex-1">
//                               <p className="font-medium truncate">{file.name}</p>
//                               <p className="text-sm text-gray-500 truncate">
//                                 {file.file_path}
//                               </p>
//                             </div>
//                           </div>

//                           <span className="text-sm text-gray-500 mx-4 flex-shrink-0">
//                             {formatFileSize(file.size || 0)}
//                           </span>

//                           <div className="flex items-center gap-2 flex-shrink-0">
//                             <button
//                               onClick={() => handleDownload(file)}
//                               disabled={isDownloading}
//                               className={`px-3 py-1.5 text-sm rounded transition-colors ${isDownloading
//                                   ? "text-gray-400 bg-gray-100 cursor-not-allowed"
//                                   : "text-blue-600 hover:text-blue-800 hover:bg-blue-50"
//                                 }`}
//                               title="Download file"
//                             >
//                               {isDownloading ? "Downloading..." : "Download"}
//                             </button>

//                             <button
//                               onClick={() => handleDeleteFile(file.id, file.name)}
//                               className="px-3 py-1.5 text-sm text-red-600 hover:text-red-800 hover:bg-red-50 rounded transition-colors flex items-center gap-1"
//                               title="Delete file"
//                             >
//                               <Trash2 className="w-4 h-4" />
//                               Delete
//                             </button>
//                           </div>
//                         </div>

//                         {/* PROGRESS BAR */}
//                         {isDownloading && (
//                           <div className="mt-3">
//                             <div className="h-2 w-full bg-gray-200 rounded overflow-hidden">
//                               {progress === -1 ? (
//                                 /* Indeterminate (no Content-Length) */
//                                 <div className="h-full w-1/3 bg-blue-500 animate-pulse rounded" />
//                               ) : (
//                                 <div
//                                   className="h-full bg-blue-500 rounded"
//                                   style={{ width: `${progress}%` }}
//                                 />
//                               )}
//                             </div>

//                             <div className="mt-1 text-xs text-gray-500">
//                               {progress === -1 ? "Downloading..." : `${progress}%`}
//                             </div>
//                           </div>
//                         )}
//                       </div>
//                     );
//                   })}
//                 </div>
//               ) : (
//                 <p className="text-gray-500">No files uploaded for this case.</p>
//               )}
//             </div>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// };

// export default CaseDetails;

import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  FileText,
  Calendar,
  MapPin,
  Clock,
  Folder,
  Trash2,
  Upload,
  Pencil,
  Save,
  X,
} from "lucide-react";
import axios from "axios";
import SimpleFileUploader from "../components/SimpleFileUploader";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { API_BASE_URL } from "../config/api";
import Swal from "sweetalert2";
// ✅ OPTIONAL: only keep if you really have GlobalUploadContext in your project
import { useGlobalUpload } from "../contexts/GlobalUploadContext";

// ✅ Format file size utility function
const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const index = Math.min(i, 4);
  return parseFloat((bytes / Math.pow(k, index)).toFixed(2)) + " " + sizes[index];
};

// ✅ Convert backend date -> YYYY-MM-DD for <input type="date">
const toDateInputValue = (value: any) => {
  if (!value) return "";
  const dt = new Date(value);
  if (isNaN(dt.getTime())) return "";
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const CaseDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [caseData, setCaseData] = useState<any | null>(null);
  const [files, setFiles] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [downloadProgress, setDownloadProgress] = useState<Record<number, number>>({});
  const [downloading, setDownloading] = useState<Record<number, boolean>>({});

  // ✅ NEW: Editing states
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [editForm, setEditForm] = useState<any>({
    description: "",
    receipt_date: "",
    fir_number: "",
    fir_date: "",
    police_station: "",
    // add more editable fields here if your model has them
  });

  // ✅ OPTIONAL: Global upload context (remove if not available in your project)
  const { getActiveUploadsCount, getCaseUploads } = useGlobalUpload();
  const activeUploadsCount = getActiveUploadsCount(id);
  const caseUploads = getCaseUploads(id || "");

  const uploadStats = useMemo(() => {
    const completed = caseUploads.filter((f: any) => f.status === "completed").length;
    const failed = caseUploads.filter((f: any) => f.status === "failed").length;
    const inQueue = caseUploads.filter(
      (f: any) => f.status === "uploading" || f.status === "pending" || f.status === "paused"
    ).length;

    return { completed, failed, inQueue };
  }, [caseUploads]);

  // ✅ Get Auth Token
  const getAuthHeaders = () => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      toast.error("Unauthorized: Please log in.");
      return null;
    }
    return { Authorization: `Bearer ${token}` };
  };

  // ✅ Fetch case details
  const fetchCaseDetails = async () => {
    try {
      setLoading(true);
      setError(null);

      const headers = getAuthHeaders();
      if (!headers) return;

      const response = await axios.get(`${API_BASE_URL}/cases/${id}/`, { headers });
      setCaseData(response.data);

      // ✅ NEW: initialize edit form (case_name intentionally excluded)
      setEditForm({
        description: response.data?.description || "",
        receipt_date: toDateInputValue(response.data?.receipt_date),
        fir_number: response.data?.fir_number || "",
        fir_date: toDateInputValue(response.data?.fir_date),
        police_station: response.data?.police_station || "",
      });

      // if backend returns files inside case response
      if (response.data?.files && Array.isArray(response.data.files)) {
        setFiles(response.data.files);
      }
    } catch (err) {
      setError("Failed to fetch case details. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ✅ Fetch files related to the selected case
  const fetchFiles = async () => {
    try {
      const headers = getAuthHeaders();
      if (!headers) return;

      const url = `${API_BASE_URL}/files/?case_id=${id}`;
      const response = await axios.get(url, { headers });

      const filesData = Array.isArray(response.data)
        ? response.data
        : response.data?.results || [];

      setFiles(filesData);
    } catch (err: any) {
      console.error("Failed to load files:", err);
      toast.error("Failed to load files.", { position: "top-right", autoClose: 3000 });
      setFiles([]);
    }
  };

  // ✅ Sync with NAS & Fetch Updated Files
  const syncWithNas = async () => {
    if (syncing) return; // Prevent multiple simultaneous syncs
    
    try {
      setSyncing(true);
      const headers = getAuthHeaders();
      if (!headers) {
        setSyncing(false);
        return;
      }

      // Show loading state
      toast.info("Syncing with NAS...", {
        position: "top-right",
        autoClose: 2000,
      });

      const response = await axios.post(
        `${API_BASE_URL}/cases/sync/`,
        {
          sync_type: "incremental",
          case_id: id ? parseInt(id) : null,
          hours: 24,
        },
        { headers }
      );

      // Get sync results
      const filesAdded = response.data?.files_added || 0;
      const filesUpdated = response.data?.files_updated || 0;
      const filesRemoved = response.data?.files_removed || 0;
      const errors = response.data?.results?.errors || [];
      const warnings = response.data?.results?.warnings || [];

      // Refresh file list
      await fetchFiles();

      // Show success message with details
      let message = "Sync completed! ";
      if (filesAdded > 0 || filesUpdated > 0 || filesRemoved > 0) {
        const parts = [];
        if (filesAdded > 0) parts.push(`${filesAdded} added`);
        if (filesUpdated > 0) parts.push(`${filesUpdated} updated`);
        if (filesRemoved > 0) parts.push(`${filesRemoved} removed`);
        message += parts.join(", ");
      } else {
        message += "No changes found.";
      }

      if (warnings.length > 0) {
        message += ` (${warnings.length} warning(s))`;
      }

      if (errors.length > 0) {
        toast.warning(`${message} Errors: ${errors.length}`, {
          position: "top-right",
          autoClose: 5000,
        });
      } else {
        toast.success(message, {
          position: "top-right",
          autoClose: 4000,
        });
      }
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || err.message || "Failed to sync. Try again.";
      toast.error(`Sync failed: ${errorMsg}`, {
        position: "top-right",
        autoClose: 5000,
      });
      console.error("Sync error:", err);
    } finally {
      setSyncing(false);
    }
  };

  // ✅ Handle upload complete - refresh file list
  const handleUploadComplete = async () => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await fetchFiles();
  };

  // ✅ Delete file from storage and database
  const handleDeleteFile = async (fileId: number, fileName: string) => {
    if (
      !window.confirm(
        `Are you sure you want to delete "${fileName}"? This will permanently remove it from storage and the database.`
      )
    ) {
      return;
    }

    try {
      const headers = getAuthHeaders();
      if (!headers) return;

      await axios.delete(`${API_BASE_URL}/files/${fileId}/`, { headers });

      toast.success(`"${fileName}" deleted successfully.`, {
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

  // ✅ Download file (large files use native URL to avoid memory/timeout; small files use blob)
  const LARGE_FILE_THRESHOLD_BYTES = 100 * 1024 * 1024; // 100 MB

  const handleDownload = async (file: any) => {
    const headers = getAuthHeaders();
    if (!headers) return;

    const fileId = Number(file.id);
    const fileSize = file.size != null ? Number(file.size) : 0;
    const useNativeDownload = fileSize > LARGE_FILE_THRESHOLD_BYTES;

    try {
      setDownloading((p) => ({ ...p, [fileId]: true }));
      setDownloadProgress((p) => ({ ...p, [fileId]: 0 }));

      if (useNativeDownload) {
        // Large file: get one-time URL and let the browser stream to disk (no JS memory buffering)
        const { data } = await axios.post(
          `${API_BASE_URL}/files/${fileId}/download-url/`,
          {},
          { headers }
        );
        const downloadUrl = data?.url;
        if (!downloadUrl) {
          toast.error("Failed to get download link.", { position: "top-right", autoClose: 3000 });
          return;
        }
        const link = document.createElement("a");
        link.href = downloadUrl;
        link.download = file.name || `file_${fileId}`;
        link.rel = "noopener noreferrer";
        document.body.appendChild(link);
        link.click();
        link.remove();
        setDownloadProgress((p) => ({ ...p, [fileId]: 100 }));
      } else {
        // Small file: fetch as blob with no timeout
        const response = await axios.get(`${API_BASE_URL}/files/${fileId}/download/`, {
          headers,
          responseType: "blob",
          timeout: 0,

          onDownloadProgress: (progressEvent) => {
            const total = progressEvent.total;
            if (total && total > 0) {
              const percent = Math.round((progressEvent.loaded * 100) / total);
              setDownloadProgress((p) => ({ ...p, [fileId]: Math.min(100, percent) }));
            } else {
              setDownloadProgress((p) => ({ ...p, [fileId]: -1 }));
            }
          },
        });

        const blob = new Blob([response.data]);
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name || `file_${fileId}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
        setDownloadProgress((p) => ({ ...p, [fileId]: 100 }));
      }
    } catch (err) {
      toast.error("Failed to download the file.", { position: "top-right", autoClose: 3000 });
    } finally {
      setTimeout(() => {
        setDownloading((p) => {
          const copy = { ...p };
          delete copy[fileId];
          return copy;
        });
        setDownloadProgress((p) => {
          const copy = { ...p };
          delete copy[fileId];
          return copy;
        });
      }, 600);
    }
  };

  // ✅ NEW: toggle edit mode
  const startEditing = () => {
    if (!caseData) return;
    setEditForm({
      description: caseData?.description || "",
      receipt_date: toDateInputValue(caseData?.receipt_date),
      fir_number: caseData?.fir_number || "",
      fir_date: toDateInputValue(caseData?.fir_date),
      police_station: caseData?.police_station || "",
    });
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    // reset form back to current caseData
    if (caseData) {
      setEditForm({
        description: caseData?.description || "",
        receipt_date: toDateInputValue(caseData?.receipt_date),
        fir_number: caseData?.fir_number || "",
        fir_date: toDateInputValue(caseData?.fir_date),
        police_station: caseData?.police_station || "",
      });
    }
  };

  // ✅ NEW: handle input change
  const onEditChange = (key: string, value: any) => {
    setEditForm((p: any) => ({ ...p, [key]: value }));
  };

  // ✅ NEW: save changes (PATCH) - DOES NOT send case_name
  const saveEdits = async () => {
    try {
      const headers = getAuthHeaders();
      if (!headers) return;

      setSaving(true);

      // Build payload without case_name
      const payload: any = {
        description: editForm.description,
        receipt_date: editForm.receipt_date || null,
        fir_number: editForm.fir_number,
        fir_date: editForm.fir_date || null,
        police_station: editForm.police_station,
      };

      const response = await axios.patch(`${API_BASE_URL}/cases/${id}/`, payload, { headers });
      toast.success("Case updated successfully.", {
        position: "top-right",
        autoClose: 2500,
      });
      // alert("Case updated successfully.");
      await Swal.fire({
    icon: "success",
    title: "Updated",
    text: "Case updated successfully.",
    timer: 2000,
    showConfirmButton: false,
  });
      
      setCaseData(response.data);
      setIsEditing(false);
    } catch (err: any) {
      
      
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.error ||
        "Failed to update case.";
      // alert(msg);
       await Swal.fire({
    icon: "error",
    title: "Update Failed",
    text: msg,
    confirmButtonText: "OK",
  });
      toast.error("msg", { position: "top-right", autoClose: 4000 });
    } finally {
      
      setSaving(false);
    }
  };

  // ✅ Load data on page load
  useEffect(() => {
    if (!id) return;

    const loadData = async () => {
      await fetchCaseDetails();
      // Don't auto-sync on page load - let user click sync button manually
      await fetchFiles();
    };

    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return (
    <div className="p-8">
      <button
        onClick={() => navigate("/cases")}
        className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-6"
      >
        <ArrowLeft className="w-5 h-5" />
        Back to Cases
      </button>

      {loading && <p className="text-gray-500">Loading case details...</p>}
      {error && <p className="text-red-600">{error}</p>}

      {!loading && !error && caseData && (
        <div className="bg-white rounded-lg shadow">
          {/* Header */}
          <div className="p-6 border-b">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-bold mb-1">{caseData.case_name}</h1>

                  {/* ✅ OPTIONAL: Active Upload badge */}
                  {activeUploadsCount > 0 && (
                    <span className="flex items-center gap-1 px-3 py-1 bg-blue-600 text-white text-sm rounded-full">
                      <Upload className="w-4 h-4 animate-pulse" />
                      {activeUploadsCount} uploading
                    </span>
                  )}
                </div>

                {/* Description (view mode) */}
                {!isEditing && <p className="text-gray-600">{caseData.description}</p>}

                {/* ✅ OPTIONAL: Upload stats */}
                {caseUploads.length > 0 && (
                  <div className="mt-3 flex gap-4 text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                      <span className="text-gray-600">{uploadStats.inQueue} in queue</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                      <span className="text-gray-600">{uploadStats.completed} completed</span>
                    </div>
                    {uploadStats.failed > 0 && (
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                        <span className="text-gray-600">{uploadStats.failed} failed</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right actions */}
              <div className="flex items-center gap-2">
                {/* ✅ NEW: Edit controls */}
                {!isEditing ? (
                  <button
                    onClick={startEditing}
                    className="px-4 py-2 border rounded-lg hover:bg-gray-50 transition-colors text-sm flex items-center gap-2"
                    title="Edit case details (case name cannot be changed)"
                  >
                    <Pencil className="w-4 h-4" />
                    Edit
                  </button>
                ) : (
                  <>
                    <button
                      onClick={cancelEditing}
                      disabled={saving}
                      className="px-4 py-2 border rounded-lg hover:bg-gray-50 transition-colors text-sm flex items-center gap-2"
                      title="Cancel editing"
                    >
                      <X className="w-4 h-4" />
                      Cancel
                    </button>
                    <button
                      onClick={saveEdits}
                      disabled={saving}
                      className={`px-4 py-2 rounded-lg transition-colors text-sm flex items-center gap-2 ${
                        saving ? "bg-gray-300 text-gray-700 cursor-not-allowed" : "bg-green-600 text-white hover:bg-green-700"
                      }`}
                      title="Save changes"
                    >
                      <Save className="w-4 h-4" />
                      {saving ? "Saving..." : "Save"}
                    </button>
                  </>
                )}

                {/* Optional Sync Button */}
                <button
                  onClick={syncWithNas}
                  disabled={syncing}
                  className={`px-4 py-2 rounded-lg transition-colors text-sm flex items-center gap-2 ${
                    syncing
                      ? "bg-gray-400 text-gray-200 cursor-not-allowed"
                      : "bg-gray-900 text-white hover:bg-gray-800 cursor-pointer"
                  }`}
                  title={syncing ? "Syncing..." : "Sync and refresh file list"}
                  type="button"
                >
                  {syncing ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      Syncing...
                    </>
                  ) : (
                    "Sync"
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="p-6">
            {/* Case Information */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              <div className="space-y-4">
                <h2 className="text-lg font-semibold">Case Information</h2>

                {/* ✅ NEW: Editable description input */}
                {isEditing && (
                  <div className="space-y-2">
                    <p className="text-sm text-gray-500">Description</p>
                    <textarea
                      value={editForm.description}
                      onChange={(e) => onEditChange("description", e.target.value)}
                      className="w-full border rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      rows={3}
                      placeholder="Enter case description..."
                    />
                  </div>
                )}

                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <Calendar className="w-5 h-5 text-gray-400" />
                    <div className="w-full">
                      <p className="text-sm text-gray-500">Receipt Date</p>
                      {!isEditing ? (
                        <p className="font-medium">
                          {caseData.receipt_date ? new Date(caseData.receipt_date).toLocaleDateString() : "—"}
                        </p>
                      ) : (
                        <input
                          type="date"
                          value={editForm.receipt_date}
                          onChange={(e) => onEditChange("receipt_date", e.target.value)}
                          className="mt-1 w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <FileText className="w-5 h-5 text-gray-400" />
                    <div className="w-full">
                      <p className="text-sm text-gray-500">FIR/DDR Number</p>
                      {!isEditing ? (
                        <p className="font-medium">{caseData.fir_number || "—"}</p>
                      ) : (
                        <input
                          type="text"
                          value={editForm.fir_number}
                          onChange={(e) => onEditChange("fir_number", e.target.value)}
                          className="mt-1 w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="Enter FIR/DDR number"
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 text-gray-400" />
                    <div className="w-full">
                      <p className="text-sm text-gray-500">FIR/DDR Date</p>
                      {!isEditing ? (
                        <p className="font-medium">
                          {caseData.fir_date ? new Date(caseData.fir_date).toLocaleDateString() : "—"}
                        </p>
                      ) : (
                        <input
                          type="date"
                          value={editForm.fir_date}
                          onChange={(e) => onEditChange("fir_date", e.target.value)}
                          className="mt-1 w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <MapPin className="w-5 h-5 text-gray-400" />
                    <div className="w-full">
                      <p className="text-sm text-gray-500">Police Station</p>
                      {!isEditing ? (
                        <p className="font-medium">{caseData.police_station || "—"}</p>
                      ) : (
                        <input
                          type="text"
                          value={editForm.police_station}
                          onChange={(e) => onEditChange("police_station", e.target.value)}
                          className="mt-1 w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="Enter police station"
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* File Upload Component */}
            <div className="mb-8">
              <SimpleFileUploader caseId={id} onUploadComplete={handleUploadComplete} />
            </div>

            {/* Files List */}
            <div className="mt-8">
              <h2 className="text-lg font-semibold mb-4">Files ({files.length})</h2>

              {files.length > 0 ? (
                <div className="space-y-3">
                  {files.map((file, index) => {
                    const fileId = Number(file.id);
                    const isDownloading = !!downloading[fileId];
                    const progress = downloadProgress[fileId]; // 0–100 or -1

                    return (
                      <div
                        key={file.id || index}
                        className="p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                      >
                        {/* TOP ROW */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <Folder className="w-5 h-5 text-blue-500 flex-shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="font-medium truncate">{file.name}</p>
                              <p className="text-sm text-gray-500 truncate">{file.file_path}</p>
                            </div>
                          </div>

                          <span className="text-sm text-gray-500 mx-4 flex-shrink-0">
                            {formatFileSize(file.size || 0)}
                          </span>

                          <div className="flex items-center gap-2 flex-shrink-0">
                            <button
                              onClick={() => handleDownload(file)}
                              disabled={isDownloading}
                              className={`px-3 py-1.5 text-sm rounded transition-colors ${
                                isDownloading
                                  ? "text-gray-400 bg-gray-100 cursor-not-allowed"
                                  : "text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                              }`}
                              title="Download file"
                            >
                              {isDownloading ? "Downloading..." : "Download"}
                            </button>

                            <button
                              onClick={() => handleDeleteFile(file.id, file.name)}
                              className="px-3 py-1.5 text-sm text-red-600 hover:text-red-800 hover:bg-red-50 rounded transition-colors flex items-center gap-1"
                              title="Delete file"
                            >
                              <Trash2 className="w-4 h-4" />
                              Delete
                            </button>
                          </div>
                        </div>

                        {/* PROGRESS BAR */}
                        {isDownloading && (
                          <div className="mt-3">
                            <div className="h-2 w-full bg-gray-200 rounded overflow-hidden">
                              {progress === -1 ? (
                                <div className="h-full w-1/3 bg-blue-500 animate-pulse rounded" />
                              ) : (
                                <div
                                  className="h-full bg-blue-500 rounded"
                                  style={{ width: `${progress}%` }}
                                />
                              )}
                            </div>

                            <div className="mt-1 text-xs text-gray-500">
                              {progress === -1 ? "Downloading..." : `${progress}%`}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-gray-500">No files uploaded for this case.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CaseDetails;

