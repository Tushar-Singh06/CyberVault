import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { FolderOpen } from "lucide-react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";

const Dashboard = () => {
  const [totalCases, setTotalCases] = useState<number>(0);
  const [recentCases, setRecentCases] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch dashboard stats from API
  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const token = localStorage.getItem("access_token");
        if (!token) {
          setError("Unauthorized: Please log in.");
          setLoading(false);
          return;
        }

        // Fetch all cases
        const response = await axios.get(`${API_BASE_URL}/cases/`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const cases = response.data;
        setTotalCases(cases.length);

        // Sort cases by creation date and get the latest 5
        setRecentCases(
          cases
            .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
            .slice(0, 5)
        );
      } catch (err) {
        setError("Failed to fetch dashboard data. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  const stats = [
    { label: "Total Cases", value: totalCases, icon: FolderOpen, color: "bg-blue-500" }
  ];

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Dashboard</h1>

      {loading && <p className="text-gray-500">Loading dashboard data...</p>}
      {error && <p className="text-red-600">{error}</p>}

      {!loading && !error && (
        <>
          {/* Stats Section */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            {stats.map(({ label, value, icon: Icon, color }) => (
              <div key={label} className="bg-white rounded-lg shadow p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-500 text-sm">{label}</p>
                    <p className="text-2xl font-bold mt-1">{value}</p>
                  </div>
                  <div className={`${color} p-3 rounded-lg`}>
                    <Icon className="w-6 h-6 text-white" />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Recent Cases Section */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Recent Cases</h2>
              <Link to="/cases" className="text-blue-600 hover:text-blue-800 text-sm font-medium">
                View all cases
              </Link>
            </div>

            {recentCases.length > 0 ? (
              <div className="space-y-4">
                {recentCases.map((case_) => (
                  <Link
                    key={case_.id}
                    to={`/cases/${case_.id}`}
                    className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100"
                  >
                    <div>
                      <p className="font-medium">{case_.case_name}</p>
                      <p className="text-sm text-gray-500">
                        Updated {new Date(case_.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-gray-500">No recent cases available.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default Dashboard;
