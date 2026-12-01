// Servicio de proyectos, enlaces opacos (by-ref), entregas, pagos, conversación y calificaciones.
import { api } from './http.js';

export const projectsApi = {
  listPath: (phase = '') => `/projects${phase ? `?phase=${encodeURIComponent(phase)}` : ''}`,
  byRefPath: (ref) => `/projects/by-ref/${encodeURIComponent(ref)}`,
  matchesPath: (id) => `/projects/${id}/matches`,
  messagesPath: (id) => `/projects/${id}/messages`,
  pendingDeliverablesPath: () => '/deliverables/pending',

  create: (body) => api('/projects', { method: 'POST', body }),
  update: (id, body) => api(`/projects/${id}`, { method: 'PATCH', body }),
  remove: (id) => api(`/projects/${id}`, { method: 'DELETE' }),
  approve: (id, body) => api(`/projects/${id}/approve`, { method: 'POST', body }),
  reject: (id, reason, version) =>
    api(`/projects/${id}/reject`, {
      method: 'POST',
      body: { reason, ...(version != null ? { version } : {}) },
    }),
  claim: (id) => api(`/projects/${id}/claim`, { method: 'POST' }),
  assign: (id, devId) => api(`/projects/${id}/assign`, { method: 'POST', body: { devId } }),
  checkout: (id) => api(`/projects/${id}/checkout`, { method: 'POST' }),
  createDeliverable: (id, body) => api(`/projects/${id}/deliverables`, { method: 'POST', body }),
  reviewDeliverable: (deliverableId, approved, feedback, version) =>
    api(`/deliverables/${deliverableId}/review`, {
      method: 'POST',
      body: { approved, feedback, ...(version != null ? { version } : {}) },
    }),
  sendMessage: (id, text) =>
    api(`/projects/${id}/messages`, { method: 'POST', body: { text } }),
  rate: (id, score, comment) =>
    api(`/projects/${id}/rating`, { method: 'POST', body: { score, comment } }),
};
