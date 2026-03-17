// API Configuration
// Auto-detect API URL based on current host
const getApiBaseUrl = () => {
  // Check environment variable first
  const envApiUrl = import.meta.env.VITE_API_BASE_URL;
  if (envApiUrl) {
    return envApiUrl;
  }
  
  // Auto-detect based on current window location
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    // If running on production server (10.14.61.44) or any IP, use that
    if (hostname === '10.14.61.44' || hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return `http://${hostname}:8000/api`;
    }
  }
  
  // Default fallback
  return 'http://localhost:8000/api';
};

export const API_BASE_URL = getApiBaseUrl();

// Debug logging
console.log('API Configuration:');
console.log('  VITE_API_BASE_URL from env:', import.meta.env.VITE_API_BASE_URL);
console.log('  Current hostname:', typeof window !== 'undefined' ? window.location.hostname : 'N/A');
console.log('  Using API_BASE_URL:', API_BASE_URL);

