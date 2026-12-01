// Servicio de autenticación, sesiones, configuración y notificaciones (DIP).
import { api } from './http.js';

export const authApi = {
  getConfig: () => api('/config'),
  getMe: () => api('/auth/me'),
  login: (email, password) => api('/auth/login', { method: 'POST', body: { email, password } }),
  register: (body) => api('/auth/register', { method: 'POST', body }),
  switchRole: (role) => api('/auth/switch-role', { method: 'POST', body: { role } }),
  logout: () => api('/auth/logout', { method: 'POST' }),
  logoutAll: () => api('/auth/logout-all', { method: 'POST' }),
  changePassword: (currentPassword, newPassword) =>
    api('/auth/password', { method: 'POST', body: { currentPassword, newPassword } }),
  forgotPassword: (email) => api('/auth/forgot', { method: 'POST', body: { email } }),
  resetPassword: (token, password) =>
    api('/auth/reset', { method: 'POST', body: { token, password } }),
  getNotifications: () => api('/notifications'),
  markNotificationsRead: (id = null) =>
    api('/notifications/read', { method: 'POST', body: { id } }),
};
