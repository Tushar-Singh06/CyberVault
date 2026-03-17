import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";

const NewCase = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    case_name: "",
    description: "",
    receipt_date: "",
    fir_number: "",
    fir_date: "",
    police_station: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Handle input change
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    
    // Validate that case_name is provided
    if (!formData.case_name || formData.case_name.trim() === "") {
      setError("Case Name is required.");
      return;
    }
    
    setLoading(true);

    try {
      const token = localStorage.getItem("access_token");
      if (!token) {
        setError("Unauthorized: Please log in.");
        setLoading(false);
        return;
      }

      // Prepare data - only send non-empty optional fields
      const submitData: any = {
        case_name: formData.case_name.trim(),
      };
      
      if (formData.description && formData.description.trim()) {
        submitData.description = formData.description.trim();
      }
      if (formData.receipt_date) {
        submitData.receipt_date = formData.receipt_date;
      }
      if (formData.fir_number && formData.fir_number.trim()) {
        submitData.fir_number = formData.fir_number.trim();
      }
      if (formData.fir_date) {
        submitData.fir_date = formData.fir_date;
      }
      if (formData.police_station && formData.police_station.trim()) {
        submitData.police_station = formData.police_station.trim();
      }

      // Send API request
      await axios.post(`${API_BASE_URL}/cases/`, submitData, {
        headers: { Authorization: `Bearer ${token}` },
      });

      // Redirect to cases list after successful creation
      navigate("/cases");
    } catch (err) {
      setError("Failed to create case. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-8">
      <button
        onClick={() => navigate("/cases")}
        className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-6"
      >
        <ArrowLeft className="w-5 h-5" />
        Back to Cases
      </button>

      <div className="max-w-2xl mx-auto">
        <h1 className="text-2xl font-bold mb-6">Create New Case</h1>

        <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-6">
          {error && <div className="mb-4 p-3 bg-red-100 text-red-700 rounded-lg">{error}</div>}

          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Case Name *</label>
              <input
                type="text"
                name="case_name"
                required
                value={formData.case_name}
                onChange={handleChange}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                rows={4}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Receipt Date</label>
                <input
                  type="date"
                  name="receipt_date"
                  value={formData.receipt_date}
                  onChange={handleChange}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">FIR/DDR Number</label>
                <input
                  type="text"
                  name="fir_number"
                  value={formData.fir_number}
                  onChange={handleChange}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">FIR/DDR Date</label>
                <input
                  type="date"
                  name="fir_date"
                  value={formData.fir_date}
                  onChange={handleChange}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Police Station</label>
                <input
                  type="text"
                  name="police_station"
                  value={formData.police_station}
                  onChange={handleChange}
                  className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-4">
            <button
              type="button"
              onClick={() => navigate("/cases")}
              className="px-4 py-2 border rounded-lg hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              disabled={loading}
            >
              {loading ? "Creating..." : "Create Case"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default NewCase;
