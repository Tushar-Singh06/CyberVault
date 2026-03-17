import { useState, useEffect } from "react";
import { RefreshCw, Clock, CheckCircle, AlertCircle, Settings, History, FileCheck } from "lucide-react";
import axios from "axios";
import { toast } from "react-toastify";
import { API_BASE_URL } from "../config/api";

interface SyncLog {
  id: string;
  sync_type: string;
  status: string;
  started_at: string;
  completed_at?: string;
  duration_seconds?: number;
  files_checked: number;
  files_added: number;
  files_removed: number;
  files_updated: number;
  folders_added: number;
  folders_removed: number;
  errors: any[];
  warnings: any[];
  is_running: boolean;
}

interface SyncManagerProps {
  caseId?: string;
}

const SyncManager: React.FC<SyncManagerProps> = ({ caseId }) => {
  const [syncLogs, setSyncLogs] = useState<SyncLog[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(false);
  const [selectedSyncType, setSelectedSyncType] = useState<'full' | 'incremental' | 'file_check'>('incremental');
  const [syncHours, setSyncHours] = useState(1);

  // Fetch sync history
  const fetchSyncHistory = async () => {
    try {
      const token = localStorage.getItem("access_token");
      const response = await axios.get(`${API_BASE_URL}/sync/history/`, {
        headers: { Authorization: `Bearer ${token}` },
        params: { limit: 10 }
      });
      setSyncLogs(response.data);
    } catch (error) {
      console.error("Failed to fetch sync history:", error);
    }
  };

  // Perform sync operation
  const performSync = async () => {
    if (isLoading) return;
    
    setIsLoading(true);
    try {
      const token = localStorage.getItem("access_token");
      const payload: any = {
        sync_type: selectedSyncType,
        hours: syncHours
      };
      
      if (caseId) {
        payload.case_id = caseId;
      }

      const response = await axios.post(`${API_BASE_URL}/cases/sync/`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });

      toast.success(`Sync completed successfully!`, {
        position: "top-right",
        autoClose: 3000,
      });

      // Refresh sync history
      await fetchSyncHistory();
      
    } catch (error: any) {
      toast.error(`Sync failed: ${error.response?.data?.error || error.message}`, {
        position: "top-right",
        autoClose: 5000,
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Toggle auto sync
  const toggleAutoSync = async () => {
    try {
      const token = localStorage.getItem("access_token");
      const endpoint = autoSyncEnabled ? "auto/disable/" : "auto/enable/";
      
      await axios.post(`${API_BASE_URL}/sync/${endpoint}`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });

      setAutoSyncEnabled(!autoSyncEnabled);
      toast.success(`Auto-sync ${!autoSyncEnabled ? 'enabled' : 'disabled'}`, {
        position: "top-right",
        autoClose: 3000,
      });
    } catch (error: any) {
      toast.error(`Failed to toggle auto-sync: ${error.response?.data?.error || error.message}`, {
        position: "top-right",
        autoClose: 3000,
      });
    }
  };

  // Verify file integrity
  const verifyFileIntegrity = async (fileId: number) => {
    try {
      const token = localStorage.getItem("access_token");
      const response = await axios.post(`${API_BASE_URL}/files/${fileId}/verify/`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });

      const result = response.data;
      if (result.status === 'verified') {
        toast.success("File integrity verified", { position: "top-right" });
      } else if (result.status === 'missing') {
        toast.warning("File not found on NAS", { position: "top-right" });
      } else if (result.status === 'size_mismatch') {
        toast.error("File size mismatch detected", { position: "top-right" });
      } else {
        toast.error(`Verification failed: ${result.message}`, { position: "top-right" });
      }
    } catch (error: any) {
      toast.error(`File verification failed: ${error.response?.data?.error || error.message}`, {
        position: "top-right",
        autoClose: 3000,
      });
    }
  };

  // Format duration
  const formatDuration = (seconds?: number): string => {
    if (!seconds) return 'N/A';
    if (seconds < 60) return `${seconds.toFixed(1)}s`;
    if (seconds < 3600) return `${(seconds / 60).toFixed(1)}m`;
    return `${(seconds / 3600).toFixed(1)}h`;
  };

  // Format date
  const formatDate = (dateString: string): string => {
    return new Date(dateString).toLocaleString();
  };

  // Get status icon
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'failed':
        return <AlertCircle className="w-4 h-4 text-red-500" />;
      case 'in_progress':
        return <RefreshCw className="w-4 h-4 text-blue-500 animate-spin" />;
      default:
        return <Clock className="w-4 h-4 text-gray-400" />;
    }
  };

  // Get sync type icon
  const getSyncTypeIcon = (type: string) => {
    switch (type) {
      case 'full':
        return <RefreshCw className="w-4 h-4" />;
      case 'incremental':
        return <Clock className="w-4 h-4" />;
      case 'file_check':
        return <FileCheck className="w-4 h-4" />;
      default:
        return <Settings className="w-4 h-4" />;
    }
  };

  useEffect(() => {
    fetchSyncHistory();
  }, []);

  return (
    <div className="space-y-6">
      {/* Sync Controls */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">Synchronization Manager</h3>
          <button
            onClick={toggleAutoSync}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              autoSyncEnabled
                ? 'bg-green-100 text-green-800 hover:bg-green-200'
                : 'bg-gray-100 text-gray-800 hover:bg-gray-200'
            }`}
          >
            Auto-sync: {autoSyncEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Sync Type</label>
            <select
              value={selectedSyncType}
              onChange={(e) => setSelectedSyncType(e.target.value as any)}
              className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="incremental">Incremental</option>
              <option value="full">Full Sync</option>
              <option value="file_check">File Check</option>
            </select>
          </div>

          {selectedSyncType === 'incremental' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Hours Back</label>
              <input
                type="number"
                min="1"
                max="24"
                value={syncHours}
                onChange={(e) => setSyncHours(parseInt(e.target.value))}
                className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          <div className="flex items-end">
            <button
              onClick={performSync}
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              {isLoading ? 'Syncing...' : 'Start Sync'}
            </button>
          </div>
        </div>

        <div className="text-sm text-gray-600">
          <p><strong>Incremental:</strong> Check files modified in the last {syncHours} hour(s)</p>
          <p><strong>Full:</strong> Complete scan of all files and folders</p>
          <p><strong>File Check:</strong> Verify integrity of specific case files</p>
        </div>
      </div>

      {/* Sync History */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-4 border-b">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5" />
            <h3 className="font-semibold">Sync History</h3>
          </div>
        </div>

        <div className="divide-y divide-gray-200 max-h-96 overflow-y-auto">
          {syncLogs.length > 0 ? (
            syncLogs.map((log) => (
              <div key={log.id} className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    {getSyncTypeIcon(log.sync_type)}
                    <div>
                      <p className="font-medium text-sm capitalize">{log.sync_type} Sync</p>
                      <p className="text-xs text-gray-500">{formatDate(log.started_at)}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    {getStatusIcon(log.status)}
                    <span className="text-sm text-gray-500">{formatDuration(log.duration_seconds)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs text-gray-600">
                  <div>
                    <span className="font-medium">Files:</span> {log.files_checked}
                  </div>
                  <div>
                    <span className="font-medium">Added:</span> {log.files_added}
                  </div>
                  <div>
                    <span className="font-medium">Removed:</span> {log.files_removed}
                  </div>
                  <div>
                    <span className="font-medium">Updated:</span> {log.files_updated}
                  </div>
                </div>

                {(log.errors.length > 0 || log.warnings.length > 0) && (
                  <div className="mt-2 text-xs">
                    {log.errors.length > 0 && (
                      <span className="text-red-600">Errors: {log.errors.length}</span>
                    )}
                    {log.warnings.length > 0 && (
                      <span className="text-yellow-600 ml-2">Warnings: {log.warnings.length}</span>
                    )}
                  </div>
                )}
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-gray-500">
              <History className="w-8 h-8 mx-auto mb-2 text-gray-400" />
              <p>No sync history available</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SyncManager;
