
import { NavLink } from 'react-router-dom';
import { Shield, FolderOpen, LayoutDashboard, LogOut, Server, FileText } from 'lucide-react';

interface SidebarProps {
  onLogout: () => void;
}

const Sidebar = ({ onLogout }: SidebarProps) => {
  const navItems = [
    { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/cases', icon: FolderOpen, label: 'Cases' },
    { to: '/osint', icon: FolderOpen, label: 'OSINT Reports' },
    { to: '/miscellaneous', icon: Server, label: 'Miscellaneous' },
    { to: '/admin-logs', icon: FileText, label: 'Admin Logs' },
  ];

  return (
    <div className="w-64 bg-gray-900 text-white p-6">
      <div className="flex items-center gap-3 mb-8">
        <Shield className="w-8 h-8" />
        <h1 className="text-xl font-bold">CyberVault</h1>
      </div>
      
      <nav className="space-y-2">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                isActive
                  ? 'bg-gray-800 text-white'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-white'
              }`
            }
          >
            <Icon className="w-5 h-5" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <button
        onClick={onLogout}
        className="flex items-center gap-3 px-4 py-3 mt-auto text-gray-400 hover:bg-gray-800 hover:text-white rounded-lg transition-colors absolute bottom-6 w-52"
      >
        <LogOut className="w-5 h-5" />
        <span>Logout</span>
      </button>
    </div>
  );
};

export default Sidebar;