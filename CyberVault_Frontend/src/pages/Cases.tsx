// import { useState, useEffect ,useMemo} from "react";
// import { Link } from "react-router-dom";
// import { Plus, Search, Filter } from "lucide-react";
// import axios from "axios";
// import { API_BASE_URL } from "../config/api";


// const Cases = () => {
//   const [cases, setCases] = useState<any[]>([]);
//   const [loading, setLoading] = useState<boolean>(true);
//   const [error, setError] = useState<string | null>(null);
//   const [searchTerm, setSearchTerm] = useState("");
//   // Fetch cases from API
  
//   useEffect(() => {
//     const fetchCases = async () => {
//       try {
//         const token = localStorage.getItem("access_token");
//         if (!token) {
//           setError("Unauthorized: Please log in.");
//           setLoading(false);
//           return;
//         }

//         const response = await axios.get(`${API_BASE_URL}/cases/`, {
//           headers: { Authorization: `Bearer ${token}` },
//         });

//         setCases(response.data); // Store API response
//       } catch (err) {
//         setError("Failed to fetch cases. Please try again.");
//       } finally {
//         setLoading(false);
//       }
//     };

//     fetchCases();
//   }, []);
  
//   const filteredCases = useMemo(() => {
//   const q = searchTerm.toLowerCase().trim();

//   if (!q) return cases;

//   return cases.filter((case_) => {
//     const combinedText = `
//       ${case_.case_name}
//       ${case_.fir_number}
//       ${case_.police_station}
//       ${new Date(case_.receipt_date).toLocaleDateString()}
//       ${new Date(case_.fir_date).toLocaleDateString()}
//     `.toLowerCase();

//     return combinedText.includes(q);
//   });
// }, [cases, searchTerm]);

//   return (
//     <div className="p-8">
//       <div className="flex justify-between items-center mb-6">
//         <h1 className="text-2xl font-bold">Cases</h1>
//         <Link
//           to="/cases/new"
//           className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
//         >
//           <Plus className="w-5 h-5" />
//           New Case
//         </Link>
//       </div>

//       {loading && <p className="text-gray-500">Loading cases...</p>}
//       {error && <p className="text-red-600">{error}</p>}

//       {!loading && !error && (
//         <div className="bg-white rounded-lg shadow">
//           <div className="p-4 border-b">
//             <div className="flex gap-4">
//               <div className="flex-1 relative">
//                 <Search className="w-5 h-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
//                 <input
//                   type="text"
//                   placeholder="Search cases..."
//                   value={searchTerm}
//                   onChange={(e) => setSearchTerm(e.target.value)}
//                   className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
//                 />
//               </div>
//               <button className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-gray-50">
//                 <Filter className="w-5 h-5" />
//                 Filters
//               </button>
//             </div>
//           </div>

//           <div className="overflow-x-auto">
//             <table className="w-full">
//               <thead className="bg-gray-50">
//                 <tr>
//                   <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
//                     Case Title
//                   </th>
//                   <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
//                     FIR/DDR Info
//                   </th>
//                   <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
//                     Police Station
//                   </th>
//                 </tr>
//               </thead>
//               <tbody className="divide-y divide-gray-200">
//                 {filteredCases.map((case_) => (
//                   <tr key={case_.id} className="hover:bg-gray-50">
//                     <td className="px-6 py-4">
//                       <Link to={`/cases/${case_.id}`} className="block">
//                         <p className="font-medium text-blue-600">{case_.case_name}</p>
//                         <p className="text-sm text-gray-500">
//                           Receipt: {new Date(case_.receipt_date).toLocaleDateString()}
//                         </p>
//                       </Link>
//                     </td>
//                     <td className="px-6 py-4">
//                       <p className="text-sm text-gray-900">{case_.fir_number}</p>
//                       <p className="text-sm text-gray-500">
//                         Date: {new Date(case_.fir_date).toLocaleDateString()}
//                       </p>
//                     </td>
//                     <td className="px-6 py-4">
//                       <p className="text-sm text-gray-900">{case_.police_station}</p>
//                     </td>
//                   </tr>
//                 ))}
//               </tbody>
//             </table>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// };

// export default Cases;

import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { Plus, Search, Filter, FolderOpen, FolderX } from "lucide-react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";

const Cases = () => {
  const [cases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  // ✅ Safe date formatter (prevents "Invalid Date" crashes when null)
  const formatDate = (d: any) => {
    if (!d) return "-";
    const dt = new Date(d);
    return isNaN(dt.getTime()) ? "-" : dt.toLocaleDateString();
  };

  useEffect(() => {
    const fetchCases = async () => {
      try {
        const token = localStorage.getItem("access_token");
        if (!token) {
          setError("Unauthorized: Please log in.");
          setLoading(false);
          return;
        }

        // 1) Get base list
        const listRes = await axios.get(`${API_BASE_URL}/cases/`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const baseCases = Array.isArray(listRes.data) ? listRes.data : [];
        if (baseCases.length === 0) {
          setCases([]);
          return;
        }

        // 2) For each case, hit retrieve endpoint to get counts (file_count/folder_count + files/folders)
        const detailed = await Promise.all(
          baseCases.map(async (c: any) => {
            try {
              const detailRes = await axios.get(`${API_BASE_URL}/cases/${c.id}/`, {
                headers: { Authorization: `Bearer ${token}` },
              });

              // Extract file names from case detail response (includes files)
              let fileNames: string[] = [];
              if (Array.isArray(detailRes.data?.files)) {
                fileNames = detailRes.data.files.map((f: any) => f.name || "").filter((n: string) => n);
              } else {
                // Fallback: fetch files separately if not included in case detail
                try {
                  const filesRes = await axios.get(`${API_BASE_URL}/files/?case_id=${c.id}`, {
                    headers: { Authorization: `Bearer ${token}` },
                  });
                  const filesData = Array.isArray(filesRes.data)
                    ? filesRes.data
                    : filesRes.data?.results || [];
                  fileNames = filesData.map((f: any) => f.name || "").filter((n: string) => n);
                } catch (fileErr) {
                  // If file fetch also fails, just use empty array
                  fileNames = [];
                }
              }

              const fileCount =
                typeof detailRes.data?.file_count === "number"
                  ? detailRes.data.file_count
                  : Array.isArray(detailRes.data?.files)
                  ? detailRes.data.files.length
                  : fileNames.length;

              const folderCount =
                typeof detailRes.data?.folder_count === "number"
                  ? detailRes.data.folder_count
                  : Array.isArray(detailRes.data?.folders)
                  ? detailRes.data.folders.length
                  : 0;

              return {
                ...c,
                file_count: fileCount,
                folder_count: folderCount,
                has_files: fileCount > 0, // ✅ use this for icon
                file_names: fileNames, // ✅ Store file names for search
              };
            } catch {
              // If detail call fails, keep case but mark as unknown/no files
              return { ...c, file_count: 0, folder_count: 0, has_files: false, file_names: [] };
            }
          })
        );

        setCases(detailed);
      } catch (err) {
        setError("Failed to fetch cases. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchCases();
  }, []);

  // Fuzzy search function - calculates similarity between two strings
  const fuzzyMatch = (text: string, query: string): boolean => {
    if (!text || !query) return false;
    
    const textLower = text.toLowerCase();
    const queryLower = query.toLowerCase();
    
    // Exact match
    if (textLower.includes(queryLower)) return true;
    
    // Fuzzy match: check if all query characters appear in order in text
    let queryIndex = 0;
    for (let i = 0; i < textLower.length && queryIndex < queryLower.length; i++) {
      if (textLower[i] === queryLower[queryIndex]) {
        queryIndex++;
      }
    }
    
    // If all characters matched, it's a fuzzy match
    if (queryIndex === queryLower.length) return true;
    
    // Also check word-by-word matching for better results
    const queryWords = queryLower.split(/\s+/).filter(w => w.length > 0);
    const textWords = textLower.split(/\s+/);
    
    // Check if all query words appear in text (in any order)
    if (queryWords.length > 1) {
      return queryWords.every(qWord => 
        textWords.some(tWord => tWord.includes(qWord) || qWord.includes(tWord))
      );
    }
    
    return false;
  };

  const filteredCases = useMemo(() => {
    const q = searchTerm.trim();
    if (!q) return cases;

    return cases.filter((case_) => {
      // Search in all fields including description and file names
      const searchFields = [
        case_?.case_name ?? "",
        case_?.description ?? "",
        case_?.fir_number ?? "",
        case_?.police_station ?? "",
        formatDate(case_?.receipt_date),
        formatDate(case_?.fir_date),
      ];

      // Add file names to search fields
      if (Array.isArray(case_?.file_names)) {
        searchFields.push(...case_.file_names);
      }

      // Check if any field matches (using fuzzy search)
      return searchFields.some(field => fuzzyMatch(String(field), q));
    });
  }, [cases, searchTerm]);

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Cases</h1>
        <Link
          to="/cases/new"
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          New Case
        </Link>
      </div>

      {loading && <p className="text-gray-500">Loading cases...</p>}
      {error && <p className="text-red-600">{error}</p>}

      {!loading && !error && (
        <div className="bg-white rounded-lg shadow">
          <div className="p-4 border-b">
            <div className="flex gap-4">
              <div className="flex-1 relative">
                <Search className="w-5 h-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search cases by name, description, FIR number, police station, or file name..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <button className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-gray-50">
                <Filter className="w-5 h-5" />
                Filters
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  {/* ✅ NEW COLUMN */}
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Case Title
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Description
                  </th>

                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    FIR/DDR Info
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Files
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Police Station
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-200">
                {filteredCases.map((case_) => (
                  <tr key={case_.id} className="hover:bg-gray-50">
                    {/* ✅ ICON: folder has files or empty */}
                    

                    <td className="px-6 py-4">
                      <Link to={`/cases/${case_.id}`} className="block">
                        <p className="font-medium text-blue-600">{case_.case_name}</p>
                        <p className="text-sm text-gray-500">
                          Receipt: {formatDate(case_.receipt_date)}
                        </p>
                      </Link>
                    </td>

                    <td className="px-6 py-4">
                      <p className="text-sm text-gray-900 line-clamp-2 max-w-md">
                        {case_?.description || "-"}
                      </p>
                    </td>

                    <td className="px-6 py-4">
                      <p className="text-sm text-gray-900">{case_?.fir_number ?? "-"}</p>
                      <p className="text-sm text-gray-500">
                        Date: {formatDate(case_.fir_date)}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {case_?.has_files ? (
                          <FolderOpen className="w-5 h-5 text-green-600" aria-label="Files present"  role="img"/>
                        ) : (
                          <FolderX className="w-5 h-5 text-gray-400" aria-label="No files"  role="img"/>
                        )}
                        <span className="text-sm text-gray-500">
                          {typeof case_?.file_count === "number" ? case_.file_count : 0}
                        </span>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <p className="text-sm text-gray-900">{case_?.police_station ?? "-"}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default Cases;

