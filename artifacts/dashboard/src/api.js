import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0',
  },
});

api.interceptors.request.use((config) => {
  if (!config.method || config.method.toLowerCase() === 'get') {
    config.params = {
      ...config.params,
      t: Date.now(),
    };
  }
  return config;
});

export default api;
