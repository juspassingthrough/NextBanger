import axios from 'axios';

const api = axios.create({
  baseURL: 'http://24.144.81.106:3000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

export default api;
