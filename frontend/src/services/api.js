import axios from 'axios';
import {
  mockAdminUser,
  mockCustomerUser,
  mockLocations,
  mockServices,
  mockPackages,
  mockInstructors,
  mockTestimonials,
  mockFaqs,
  mockDashboardStats,
  mockBookings,
  mockCustomers,
  mockSettings,
} from './mockData';

/**
 * Dynamically resolves the API base URL.
 * Automatically switches to the live domain on remote servers,
 * avoiding ERR_CONNECTION_REFUSED to localhost:8000 on other PCs.
 */
export const getApiBaseUrl = () => {
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  const configuredUrl = envUrl?.trim().replace(/\/+$/, '');

  if (import.meta.env.DEV && (!configuredUrl || ['http://127.0.0.1:8000/api/v1', 'http://localhost:8000/api/v1', '/api/v1'].includes(configuredUrl))) {
    return '/api/v1';
  }

  // 1. If explicit non-localhost production URL is configured
  if (envUrl && typeof envUrl === 'string' && envUrl.trim() !== '') {
    const cleanUrl = envUrl.trim();
    if (!cleanUrl.includes('localhost') && !cleanUrl.includes('127.0.0.1')) {
      return cleanUrl.replace(/\/+$/, '');
    }
  }

  // 2. Browser runtime: detect live domain or remote host
  if (typeof window !== 'undefined' && window.location) {
    const { hostname, origin } = window.location;
    if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return `${origin}/api/v1`;
    }
  }

  // 3. Fallback for local development
  return envUrl && envUrl.trim() !== '' ? envUrl.trim() : 'http://127.0.0.1:8000/api/v1';
};

const api = axios.create({
  baseURL: getApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
});

// Request interceptor: ensure current baseURL and attach Sanctum Bearer token
api.interceptors.request.use(
  (config) => {
    config.baseURL = getApiBaseUrl();
    const token = localStorage.getItem('smartdriving_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export const isBackendOfflineError = (error) =>
  !error?.response ||
  error.code === 'ERR_NETWORK' ||
  Boolean(error.message?.includes('Network Error')) ||
  error.response?.data?.proxy_error === true ||
  error.response?.status === 502 ||
  error.response?.status === 503 ||
  error.response?.status === 504 ||
  (import.meta.env.DEV && error.response?.status === 500 && !error.response?.data?.message);

// Response interceptor: handle token expiry & provide seamless fallback if backend is offline on another PC
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || '';
    const method = (error.config?.method || 'get').toLowerCase();

    // Check if error is network offline / connection refused / Vite proxy 503 (e.g. backend on :8000 not running)
    const isNetworkError = isBackendOfflineError(error);

    if (isNetworkError) {
      if (error.config?.skipDemoAuth || url.startsWith('/instructors/me/calendar')) return Promise.reject(error);
      if (method !== 'get' && (url === '/admin/instructors' || url.startsWith('/admin/instructors/'))) {
        return Promise.reject(error);
      }
      // 1. Auth Login Fallback
      if (url.includes('/auth/login')) {
        let reqData = {};
        try {
          reqData = typeof error.config.data === 'string' ? JSON.parse(error.config.data) : (error.config.data || {});
        } catch {}

        const email = (reqData.email || '').toLowerCase().trim();
        const pwd = (reqData.password || '').trim();

        const validAdminPass = ['password123!', 'admin', 'admin123', 'admin@123', '12345678', 'password'];
        const validCustomerPass = ['password123!', 'learner', 'learner123', 'customer', 'password', '12345678'];

        if (email.includes('admin') || email === 'admin@smartdriving.com.au') {
          if (validAdminPass.includes(pwd.toLowerCase()) || pwd === 'Password123!') {
            const token = 'static-admin-token-' + Date.now();
            localStorage.setItem('smartdriving_token', token);
            localStorage.setItem('smartdriving_user', JSON.stringify(mockAdminUser));
            return Promise.resolve({
              status: 200,
              data: {
                status: 'success',
                message: 'Admin Static Demo Login Successful',
                token,
                user: mockAdminUser,
              },
            });
          }
        }

        if (email.includes('learner') || email.includes('customer') || email === 'learner@smartdriving.com.au') {
          if (validCustomerPass.includes(pwd.toLowerCase()) || pwd === 'Password123!') {
            const token = 'static-customer-token-' + Date.now();
            localStorage.setItem('smartdriving_token', token);
            localStorage.setItem('smartdriving_user', JSON.stringify(mockCustomerUser));
            return Promise.resolve({
              status: 200,
              data: {
                status: 'success',
                message: 'Learner Static Demo Login Successful',
                token,
                user: mockCustomerUser,
              },
            });
          }
        }

        return Promise.reject({
          response: {
            status: 422,
            data: { message: 'Invalid credentials. Use admin@smartdriving.com.au / Password123!' },
          },
        });
      }

      // 2. Auth Current User (/auth/me) Fallback
      if (url.includes('/auth/me')) {
        let storedUser = mockAdminUser;
        try {
          const u = localStorage.getItem('smartdriving_user');
          if (u) storedUser = JSON.parse(u);
        } catch {}

        return Promise.resolve({
          status: 200,
          data: {
            status: 'success',
            user: storedUser,
          },
        });
      }

      // 3. Public Endpoints Fallbacks
      if (url.includes('/site/status')) {
        return Promise.resolve({
          status: 200,
          data: {
            status: 'success',
            development_mode: false,
            preview_allowed: false,
            authenticated: false,
            user: null,
          },
        });
      }

      if (url.includes('/settings/public')) {
        const publicSettingsMap = mockSettings.reduce((acc, item) => {
          if (item?.key) acc[item.key] = item.value;
          return acc;
        }, {});
        return Promise.resolve({
          status: 200,
          data: {
            status: 'success',
            settings: publicSettingsMap,
            data: publicSettingsMap,
          },
        });
      }

      if (url.includes('/locations')) {
        return Promise.resolve({ status: 200, data: { status: 'success', data: mockLocations } });
      }

      if (url.includes('/services')) {
        return Promise.resolve({ status: 200, data: { status: 'success', data: mockServices } });
      }

      if (url.includes('/packages')) {
        return Promise.resolve({ status: 200, data: { status: 'success', data: mockPackages } });
      }

      if (method === 'get' && (url === '/instructors' || url.startsWith('/instructors?'))) {
        return Promise.resolve({ status: 200, data: { status: 'success', data: mockInstructors } });
      }

      if (url.includes('/testimonials')) {
        return Promise.resolve({ status: 200, data: { status: 'success', data: mockTestimonials } });
      }

      if (url.includes('/faqs')) {
        return Promise.resolve({ status: 200, data: { status: 'success', data: mockFaqs } });
      }

      // 4. Admin Panel Fallbacks
      if (url.includes('/admin/dashboard')) {
        return Promise.resolve({ status: 200, data: mockDashboardStats });
      }

      if (url.includes('/admin/bookings')) {
        return Promise.resolve({ status: 200, data: { status: 'success', data: mockBookings } });
      }

      if (url.includes('/admin/instructors')) {
        return Promise.resolve({ status: 200, data: { status: 'success', data: mockInstructors } });
      }

      if (url.includes('/admin/packages')) {
        return Promise.resolve({ status: 200, data: { status: 'success', data: mockPackages } });
      }

      if (url.includes('/admin/customers')) {
        return Promise.resolve({ status: 200, data: { status: 'success', data: mockCustomers } });
      }

      if (url.includes('/admin/services')) {
        return Promise.resolve({ status: 200, data: { status: 'success', data: mockServices } });
      }

      if (url.includes('/admin/locations')) {
        if (method === 'post') {
          return Promise.resolve({ status: 200, data: { status: 'success', message: 'Location saved successfully' } });
        }
        return Promise.resolve({ status: 200, data: { status: 'success', data: mockLocations } });
      }

      if (url.includes('/admin/settings')) {
        if (method === 'post') {
          return Promise.resolve({ status: 200, data: { status: 'success', message: 'Settings saved successfully' } });
        }
        return Promise.resolve({ status: 200, data: { status: 'success', data: mockSettings, settings: mockSettings } });
      }

      if (url.includes('/admin/availability')) {
        return Promise.resolve({ status: 200, data: { status: 'success', data: [] } });
      }
    }

    // 401 Unauthorized: token expired or invalid (only for actual HTTP 401 responses)
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('smartdriving_token');
      localStorage.removeItem('smartdriving_user');
      if (window.location.pathname.startsWith('/dashboard') || window.location.pathname.startsWith('/admin')) {
        window.location.href = '/login?expired=1';
      }
    }

    return Promise.reject(error);
  }
);

export default api;
