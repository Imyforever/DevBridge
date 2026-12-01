// Servicio de tickets de soporte y trazabilidad en el grafo (DIP).
import { api } from './http.js';

export const ticketsApi = {
  listPath: (projectId = '') =>
    `/tickets${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`,

  create: (body) => api('/tickets', { method: 'POST', body }),
  updateStatus: (id, status) => api(`/tickets/${id}`, { method: 'PATCH', body: { status } }),
  remove: (id) => api(`/tickets/${id}`, { method: 'DELETE' }),
  trace: (id) => api(`/tickets/${id}/trace`),
};
