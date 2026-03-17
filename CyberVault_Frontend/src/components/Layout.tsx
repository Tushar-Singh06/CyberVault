import { Outlet, useNavigate } from "react-router-dom";
import Sidebar from "./Sidebar";
import { useAuth } from "../contexts/AuthContext";

const Layout = () => {
  const { logout } = useAuth();
  const navigate = useNavigate(); // ✅ Get navigate function

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Pass logout function with navigate */}
      <Sidebar onLogout={() => logout(navigate)} />
      <div className="flex-1 overflow-auto">
        <Outlet />
      </div>
    </div>
  );
};

export default Layout;
