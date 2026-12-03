import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

export const resolveImageUrl = (imagePath, fallback = '') => {
  if (!imagePath) return fallback;
  return imagePath.startsWith('/uploads') ? `${API_ORIGIN}${imagePath}` : imagePath;
};

export const getStoredToken = () => {
  const raw = localStorage.getItem('token');
  if (!raw || raw === 'undefined' || raw === 'null') {
    if (raw) localStorage.removeItem('token');
    return null;
  }
  return raw;
};

const API = axios.create({
  baseURL: API_BASE_URL,
});

export default API;
