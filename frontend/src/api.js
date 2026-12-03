import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');
export const TOKEN_FEE = 75;

export const SPECIALITIES = [
  'General physician',
  'Gynecologist',
  'Dermatologist',
  'Pediatricians',
  'Neurologist',
  'Gastroenterologist',
];

export const INITIAL_DOCTOR_FORM = {
  name: '',
  email: '',
  password: '',
  speciality: SPECIALITIES[0],
  degree: 'MBBS',
  experience: '0',
  fees: '50',
  addressLine1: '',
  addressLine2: '',
  about: '',
};

export const formatDoctorName = (name) => {
  const trimmed = String(name || '').trim();
  if (!trimmed) return '';
  if (/^dr\.\s*/i.test(trimmed)) return trimmed.replace(/^dr\.\s*/i, 'Dr. ');
  if (/^dr\s+/i.test(trimmed)) return trimmed.replace(/^dr\s+/i, 'Dr. ');
  return `Dr. ${trimmed}`;
};

export const toAppDate = (dateObj) =>
  `${dateObj.getDate()}/${dateObj.getMonth() + 1}/${dateObj.getFullYear()}`;

export const parseAppDate = (appDate) => {
  const parts = String(appDate || '').split('/');
  if (parts.length !== 3) return null;
  const [day, month, year] = parts.map(Number);
  if (!day || !month || !year) return null;
  return new Date(year, month - 1, day);
};

export const appDateToInput = (appDate) => {
  const parts = String(appDate || '').split('/');
  if (parts.length !== 3) return '';
  const [day, month, year] = parts;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

export const inputToAppDate = (isoDate) => {
  const parts = String(isoDate || '').split('-');
  if (parts.length !== 3) return '';
  const [year, month, day] = parts;
  return `${Number(day)}/${Number(month)}/${year}`;
};

export const parseTime12hToMinutes = (timeStr) => {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(timeStr || '').trim());
  if (!match) return null;
  let hours = Number(match[1]);
  const mins = Number(match[2]);
  const period = match[3].toUpperCase();
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return hours * 60 + mins;
};

export const generateSlotLabels = (startTime24, endTime24, intervalMinutes) => {
  const sMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(startTime24 || '').trim());
  const eMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(endTime24 || '').trim());
  const step = Number(intervalMinutes);
  if (!sMatch || !eMatch || !Number.isInteger(step) || step < 5 || step > 240) return [];
  const startMin = Number(sMatch[1]) * 60 + Number(sMatch[2]);
  const endMin = Number(eMatch[1]) * 60 + Number(eMatch[2]);
  if (endMin - startMin < step) return [];

  const slots = [];
  for (let t = startMin; t + step <= endMin; t += step) {
    const h24 = Math.floor(t / 60);
    const m = t % 60;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    slots.push(`${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`);
  }
  return slots;
};

export const resolveImageUrl = (imagePath, fallback = '') => {
  if (!imagePath) return fallback;
  return imagePath.startsWith('/uploads') ? `${API_ORIGIN}${imagePath}` : imagePath;
};

export const getStoredToken = (key = 'token') => {
  const raw = localStorage.getItem(key);
  if (!raw || raw === 'undefined' || raw === 'null') {
    if (raw) localStorage.removeItem(key);
    return null;
  }
  return raw;
};

export const authHeaders = (token) => ({
  Authorization: `Bearer ${token}`,
});

const API = axios.create({
  baseURL: API_BASE_URL,
});

export default API;
