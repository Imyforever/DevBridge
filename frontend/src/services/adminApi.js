// Servicio de analítica, cotizador público, aprobación de programadores, historial y mapa de conexiones.
import { api } from './http.js';

export const adminApi = {
  publicStatsPath: () => '/public/stats',
  dashboardPath: () => '/analytics/dashboard',
  bountiesPath: () => '/analytics/bounties',
  skillGapPath: () => '/analytics/skill-gap',
  collaborativePath: () => '/analytics/collaborative',
  pendingDevelopersPath: () => '/admin/developers/pending',
  auditPath: (action = '') => `/audit${action ? `?action=${encodeURIComponent(action)}` : ''}`,

  estimateProject: (body) => api('/public/estimate', { method: 'POST', body }),
  approveDeveloper: (id) => api(`/admin/users/${encodeURIComponent(id)}/approve`, { method: 'POST' }),
  rejectDeveloper: (id, reason) =>
    api(`/admin/users/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: reason ? { reason } : {},
    }),
  getGraphOverview: () => api('/graph/overview'),
  getGraphNeighborhood: (key, depth = 2) =>
    api(`/graph/neighborhood/${encodeURIComponent(key)}?depth=${depth}`),
  getGraphPath: (from, to) =>
    api(`/graph/path?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
};
