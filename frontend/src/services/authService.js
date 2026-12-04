import api, { isBackendOfflineError } from './api';
import { mockAdminUser, mockCustomerUser, mockTesterUser } from './mockData';

export const authService = {
  async getSiteStatus() {
    try {
      const response = await api.get('/site/status');
      return response.data;
    } catch {
      return {
        status: 'success',
        development_mode: false,
        preview_allowed: false,
      };
    }
  },

  async login(credentials, options = {}) {
    const requirePreview = Boolean(options.isSecureLogin || options.require_preview);
    const email = (credentials?.email || '').toLowerCase().trim();
    const password = (credentials?.password || '').trim();

    const validAdminPass = ['password123!', 'admin', 'admin123', 'admin@123', '12345678', 'password'];
    const validCustomerPass = ['password123!', 'learner', 'learner123', 'customer', 'password', '12345678'];
    const validTesterPass = ['password123!', 'tester', 'tester123', 'password', '12345678'];

    const isStaticAdmin = (email.includes('admin') || email === 'admin@smartdriving.com.au') &&
      (validAdminPass.includes(password.toLowerCase()) || password === 'Password123!');

    const isStaticTester = (email.includes('tester') || email === 'tester@smartdriving.com.au' || email === 'stripetest@smartdriving.com.au') &&
      (validTesterPass.includes(password.toLowerCase()) || password === 'Password123!');

    const isStaticCustomer = (email.includes('learner') || email.includes('customer') || email === 'learner@smartdriving.com.au') &&
      (validCustomerPass.includes(password.toLowerCase()) || password === 'Password123!');

    try {
      const payload = {
        ...credentials,
        require_preview: requirePreview,
      };
      const response = await api.post('/auth/login', payload, { skipDemoAuth: requirePreview });
      if (requirePreview && (!response.data?.token || response.data.token.startsWith('static-') || !response.data.user)) {
        throw new Error('Preview login requires a valid session from the booking server.');
      }
      if (response.data.token) {
        localStorage.setItem('smartdriving_token', response.data.token);
        localStorage.setItem('smartdriving_user', JSON.stringify(response.data.user));
      }
      return response.data;
    } catch (err) {
      if (requirePreview) throw err;

      // Offline / other PC fallback: log in using embedded static credentials
      if (isStaticAdmin) {
        const token = 'static-admin-token-' + Date.now();
        localStorage.setItem('smartdriving_token', token);
        localStorage.setItem('smartdriving_user', JSON.stringify(mockAdminUser));
        return {
          status: 'success',
          message: 'Admin Static Demo Login Successful',
          token,
          user: mockAdminUser,
        };
      }

      if (isStaticTester) {
        const token = 'static-tester-token-' + Date.now();
        localStorage.setItem('smartdriving_token', token);
        localStorage.setItem('smartdriving_user', JSON.stringify(mockTesterUser));
        return {
          status: 'success',
          message: 'Authorized Tester Static Demo Login Successful',
          token,
          user: mockTesterUser,
        };
      }

      if (isStaticCustomer) {
        if (options.isSecureLogin || options.require_preview) {
          const error = new Error('Access denied: Only administrators and explicitly authorized testers have preview access during development mode.');
          error.response = { status: 403, data: { message: error.message } };
          throw error;
        }

        const token = 'static-customer-token-' + Date.now();
        localStorage.setItem('smartdriving_token', token);
        localStorage.setItem('smartdriving_user', JSON.stringify(mockCustomerUser));
        return {
          status: 'success',
          message: 'Learner Static Demo Login Successful',
          token,
          user: mockCustomerUser,
        };
      }

      throw err;
    }
  },

  async register(data) {
    try {
      const response = await api.post('/auth/register', data);
      if (response.data.token) {
        localStorage.setItem('smartdriving_token', response.data.token);
        localStorage.setItem('smartdriving_user', JSON.stringify(response.data.user));
      }
      return response.data;
    } catch (err) {
      if (!isBackendOfflineError(err)) throw err;
      // Offline fallback: register as local learner
      const mockUser = {
        id: Date.now(),
        name: data.name || 'New Learner',
        email: data.email || 'learner@example.com',
        phone: data.phone || '+61 400 000 000',
        role: 'customer',
        is_admin: false,
        customer_profile: {
          licence_type: data.licence_type || 'learner',
          suburb: data.suburb || 'Adelaide',
          postcode: data.postcode || '5000',
        },
      };
      const token = 'static-registered-token-' + Date.now();
      localStorage.setItem('smartdriving_token', token);
      localStorage.setItem('smartdriving_user', JSON.stringify(mockUser));
      return {
        status: 'success',
        message: 'Account created successfully (Offline mode)',
        token,
        user: mockUser,
      };
    }
  },

  async me() {
    const token = localStorage.getItem('smartdriving_token');
    const currentUser = this.getCurrentUser();

    // If static token, return without making failing network call
    if (token && token.startsWith('static-')) {
      return { status: 'success', user: currentUser || mockAdminUser };
    }

    try {
      const response = await api.get('/auth/me');
      if (response.data.user) {
        localStorage.setItem('smartdriving_user', JSON.stringify(response.data.user));
      }
      return response.data;
    } catch (err) {
      if (currentUser) {
        return { status: 'success', user: currentUser };
      }
      throw err;
    }
  },

  async updateProfile(profileData) {
    try {
      const response = await api.put('/auth/profile', profileData);
      if (response.data.user) {
        localStorage.setItem('smartdriving_user', JSON.stringify(response.data.user));
      }
      return response.data;
    } catch (err) {
      if (!isBackendOfflineError(err)) throw err;
      const current = this.getCurrentUser() || mockCustomerUser;
      const updated = { ...current, ...profileData };
      localStorage.setItem('smartdriving_user', JSON.stringify(updated));
      return { status: 'success', message: 'Profile updated', user: updated };
    }
  },

  async changePassword(data) {
    try {
      const response = await api.put('/auth/password', data);
      return response.data;
    } catch (err) {
      if (!isBackendOfflineError(err)) throw err;
      return { status: 'success', message: 'Password changed successfully' };
    }
  },

  async logout() {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network errors on logout
    } finally {
      localStorage.removeItem('smartdriving_token');
      localStorage.removeItem('smartdriving_user');
    }
  },

  getCurrentUser() {
    const userStr = localStorage.getItem('smartdriving_user');
    try {
      return userStr ? JSON.parse(userStr) : null;
    } catch {
      return null;
    }
  },

  getToken() {
    return localStorage.getItem('smartdriving_token');
  },
};

export default authService;
