import axios from 'axios';

// If VITE_API_URL is configured (e.g. on Vercel), use it. Otherwise use relative '/api' for Vite dev proxy.
export const API_BASE = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace(/\/$/, '')
  : '';

const api = axios.create({
  baseURL: `${API_BASE}/api`,
  timeout: 45000,
});

export const getAssetUrl = (path) => {
  if (!path) return '';
  if (
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('blob:') ||
    path.startsWith('data:')
  ) {
    return path;
  }
  return `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;
};

export const analyzeMeal = async (file) => {
  const formData = new FormData();
  formData.append('meal_image', file);
  const res = await api.post('/analyze', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return res.data;
};

export const submitFeedback = async (feedbackData) => {
  const res = await api.post('/feedback', feedbackData);
  return res.data;
};

export const fetchMeals = async () => {
  const res = await api.get('/meals');
  return res.data;
};

export const fetchHealth = async () => {
  const res = await api.get('/health');
  return res.data;
};

export default api;

