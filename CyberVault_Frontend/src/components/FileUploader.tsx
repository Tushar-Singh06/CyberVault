import { useState } from "react";
import axios from "axios";
import { UploadCloud, X } from "lucide-react";
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { API_BASE_URL } from "../config/api";

const FileUploader = ({ caseId, onUploadComplete }: { caseId: string | undefined; onUploadComplete: () => void }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  // ✅ Handle File Drop
  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setFiles([...files, ...Array.from(event.dataTransfer.files)]);
  };

  // ✅ Handle File Selection
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      setFiles([...files, ...Array.from(event.target.files)]);
    }
  };

  // ✅ Remove Selected File
  const removeFile = (index: number) => {
    setFiles(files.filter((_, i) => i !== index));
  };

  // ✅ Upload Files with Progress Tracking
  const handleUpload = async () => {
    if (!files.length || !caseId) return;
    setUploading(true);
    setError(null);
    setUploadProgress(0);

    try {
        const formData = new FormData();

        // ✅ Append `case_id` inside FormData and print it
        formData.append("case_id", caseId.toString());

        // ✅ Append multiple files and print each file
        files.forEach((file) => {
            formData.append("file", file);
            console.log("Appending File:", file.name);
        });

        // ✅ Print FormData values (Debugging)
        for (let pair of formData.entries()) {
            console.log("FormData Key:", pair[0], "=>", pair[1]);
        }

        const token = localStorage.getItem("access_token");

        const response = await axios.post(`${API_BASE_URL}/files/upload/`, formData, {
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "multipart/form-data",
            },
            onUploadProgress: (progressEvent) => {
                if (progressEvent.total) {
                    const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                    setUploadProgress(percentCompleted);
                }
            },
        });

        if (response.status === 201) {
            console.log("File Upload Response:", response.data);
            toast.success("Files uploaded successfully!", { position: "top-right", autoClose: 3000 });
            setFiles([]);  // ✅ Clear uploaded files from UI
            setUploadProgress(0);
            onUploadComplete();  // ✅ Refresh file list after upload
        }
    } catch (err) {
        // console.error("Upload Error:", err.response?.data || err.message);
        setError("Failed to upload files.");
        toast.error("Upload failed. Please try again.", { position: "top-right", autoClose: 3000 });
    } finally {
        setUploading(false);
    }
};




  return (
    <div className="border-dashed border-2 border-gray-300 p-6 rounded-lg text-center">
      <div
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        className="p-6 border border-dashed border-gray-300 rounded-lg bg-gray-50 hover:bg-gray-100 cursor-pointer"
      >
        <UploadCloud className="w-10 h-10 mx-auto text-blue-500" />
        <p className="text-gray-500">Drag & drop files here</p>
      </div>

      {/* File Selection Button */}
      <label className="mt-2 inline-block cursor-pointer text-blue-600">
        <input type="file" multiple onChange={handleFileChange} className="hidden" />
        Browse Files
      </label>

      {/* Show Selected Files */}
      {files.length > 0 && (
        <div className="mt-4">
          <h2 className="text-sm font-semibold mb-2">Selected Files:</h2>
          <ul className="border p-2 rounded-lg bg-gray-50 max-h-32 overflow-auto">
            {files.map((file, index) => (
              <li key={index} className="flex justify-between items-center px-3 py-1 border-b last:border-0">
                <span className="text-sm">{file.name}</span>
                <button onClick={() => removeFile(index)} className="text-red-500">
                  <X className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Upload Button */}
      {files.length > 0 && (
        <>
          <button
            onClick={handleUpload}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg mt-4"
            disabled={uploading}
          >
            {uploading ? "Uploading..." : "Upload"}
          </button>

          {/* ✅ Progress Bar */}
          {uploading && (
            <div className="mt-4 w-full bg-gray-200 rounded-full h-2.5">
              <div
                className="bg-blue-600 h-2.5 rounded-full"
                style={{ width: `${uploadProgress}%` }}
              ></div>
            </div>
          )}
        </>
      )}

      {error && <p className="text-red-500 mt-2">{error}</p>}
    </div>
  );
};

export default FileUploader;
