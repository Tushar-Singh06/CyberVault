import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import Cases from "./pages/Cases";
import NewCase from "./pages/NewCase";
import CaseDetails from "./pages/CaseDetails";
import Login from "./pages/Login";
import OsintReports from "./pages/OsintReports";
import Miscellaneous from "./pages/Miscellaneous";
import AdminLogs from "./pages/AdminLogs";
import ProtectedRoute from "./components/ProtectedRoute";
import { AuthProvider } from "./contexts/AuthContext";
import { GlobalUploadProvider } from "./contexts/GlobalUploadContext";
import GlobalUploadPanel from "./components/GlobalUploadPanel";
import { API_BASE_URL } from "./config/api";

function App() {
  return (
    <Router>
      <AuthProvider>
        <GlobalUploadProvider apiBaseUrl={API_BASE_URL}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<Layout />}>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/cases" element={<Cases />} />
                <Route path="/cases/new" element={<NewCase />} />
                <Route path="/cases/:id" element={<CaseDetails />} />
                <Route path="/osint" element={<OsintReports />} />
                <Route path="/miscellaneous" element={<Miscellaneous />} />
                <Route path="/admin-logs" element={<AdminLogs />} />
              </Route>
            </Route>
          </Routes>
          
          {/* Global Upload Panel - Shows on all pages */}
          <GlobalUploadPanel />
        </GlobalUploadProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;