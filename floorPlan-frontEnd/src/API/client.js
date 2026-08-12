import axios from 'axios';

export const getApiUrl = () => {
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
    return '';
  }
  return import.meta.env.VITE_API_URL || '';
};

const api = axios.create({
  baseURL: getApiUrl(),
  headers: {
    'Content-Type': 'application/json',
    'X-App-Client': 'FloorplanApp',
  },
  withCredentials: true,
});

const CSRF_COOKIE_NAME = 'csrf_token';
const UNSAFE_METHODS = new Set(['post', 'put', 'patch', 'delete']);

function getCookie(name) {
  if (typeof document === 'undefined') return '';
  const encodedName = `${encodeURIComponent(name)}=`;
  return document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(encodedName))
    ?.slice(encodedName.length) || '';
}

async function ensureCsrfToken() {
  let token = getCookie(CSRF_COOKIE_NAME);
  if (token) return decodeURIComponent(token);

  await axios.get(`${getApiUrl()}/api/csrf-token`, { withCredentials: true });
  token = getCookie(CSRF_COOKIE_NAME);
  return token ? decodeURIComponent(token) : '';
}

api.interceptors.request.use(async (config) => {
  const method = (config.method || 'get').toLowerCase();

  const token = getCookie('token');
  if (token) {
    config.headers = config.headers || {};
    config.headers['Authorization'] = `Bearer ${decodeURIComponent(token)}`;
  }

  if (UNSAFE_METHODS.has(method)) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      config.headers = config.headers || {};
      config.headers['X-CSRF-Token'] = csrfToken;
    }
  }
  return config;
});

export function truncate(str, maxLen = 500) {
  if (typeof str !== 'string') return '';
  return str.slice(0, maxLen);
}

export function extractError(error, fallback = 'Something went wrong. Please try again.') {
  const detail = error.response?.data?.detail;

  if (!detail) return fallback;
  if (Array.isArray(detail)) {
    return detail
      .map((e) => (typeof e === 'object' ? e.msg : String(e)))
      .join(', ');
  }
  return typeof detail === 'string' ? detail : fallback;
}

export default api;
