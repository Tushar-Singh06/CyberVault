import React, { createContext, useContext, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";


interface AuthContextType {
  user: boolean;
  login: (username: string, password: string, navigate: (path: string) => void) => Promise<void>;
  logout: (navigate: (path: string) => void) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<boolean>(() => !!localStorage.getItem("access_token"));

  // Function to log in
  const login = async (username: string, password: string, navigate: (path: string) => void) => {
    try {
      const response = await axios.post(`${API_BASE_URL}/auth/login/`, {
        username,
        password
      });

      const { access, refresh } = response.data;

      localStorage.setItem("access_token", access);
      localStorage.setItem("refresh_token", refresh);

      setUser(true);
      navigate("/dashboard"); // ✅ Use navigate function passed from component
    } catch (error) {
      throw new Error("Invalid credentials");
    }
  };

  // Function to log out
  const logout = (navigate: (path: string) => void) => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");

    setUser(false);
    navigate("/login"); // ✅ Use navigate function passed from component
  };

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook for using authentication
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
