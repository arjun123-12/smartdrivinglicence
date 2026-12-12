import api, { isBackendOfflineError } from './api';
import { mockCustomerUser } from './mockData';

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
    const { audience } = options;
    const response = await api.post('/auth/login', {
      ...credentials,
      require_preview: requirePreview,
      ...(audience && { audience }),
    }, { skipDemoAuth: true });

    const { token, user } = response.data;
    if (!token || token.startsWith('static-') || !user || (audience && user.role !== audience)) {
      throw new Error('Sign in requires a valid session for this account type.');
    }

    localStorage.setItem('smartdriving_token', token);
    localStorage.setItem('smartdriving_user', JSON.stringify(user));
    return response.data;
  },

  async register(data) {
    const response = await api.post('/auth/register', data, { skipDemoAuth: true });
    const { token, user } = response.data;
    if (!token || token.startsWith('static-') || user?.role !== 'customer') {
      throw new Error('Sign up requires a valid session from the booking server.');
    }
    localStorage.setItem('smartdriving_token', token);
    localStorage.setItem('smartdriving_user', JSON.stringify(user));
    return response.data;
  },

  async me() {
    const response = await api.get('/auth/me', { skipDemoAuth: true });
    if (response.data.user) {
      localStorage.setItem('smartdriving_user', JSON.stringify(response.data.user));
    }
    return response.data;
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

  async checkBookingEmail(email) {
    const response = await api.post('/booking-auth/check-email', { email }, { skipDemoAuth: true });
    return response.data;
  },

  async sendBookingOtp(email) {
    const response = await api.post('/booking-auth/send-otp', { email }, { skipDemoAuth: true });
    return response.data;
  },

  async verifyBookingOtp(email, code) {
    const response = await api.post('/booking-auth/verify-otp', { email, code }, { skipDemoAuth: true });
    const { token, user } = response.data;
    if (token && !token.startsWith('static-') && user?.role === 'customer') {
      localStorage.setItem('smartdriving_token', token);
      localStorage.setItem('smartdriving_user', JSON.stringify(user));
    }
    return response.data;
  },

  async verifyPasswordSetup(params) {
    const response = await api.get('/auth/password-setup/verify', { params, skipDemoAuth: true });
    return response.data;
  },

  async completePasswordSetup(payload) {
    const response = await api.post('/auth/password-setup', payload, { skipDemoAuth: true });
    const { token, user } = response.data;
    if (token && !token.startsWith('static-') && user) {
      localStorage.setItem('smartdriving_token', token);
      localStorage.setItem('smartdriving_user', JSON.stringify(user));
    }
    return response.data;
  },

  async forgotPassword(email) {
    const response = await api.post('/auth/forgot-password', { email }, { skipDemoAuth: true });
    return response.data;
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
