// Servicio de usuarios, perfil, CV en PDF y catálogo de habilidades (DIP).
import { api, apiUpload, apiBlob } from './http.js';

export const usersApi = {
  listPath: (role = '') => `/users${role ? `?role=${encodeURIComponent(role)}` : ''}`,
  reviewsPath: () => '/users/me/reviews',
  skillsPath: () => '/skills',

  updateMe: (body) => api('/users/me', { method: 'PATCH', body }),
  updateMySkills: (skills) => api('/users/me/skills', { method: 'PUT', body: { skills } }),
  updateUser: (id, body) => api(`/users/${id}`, { method: 'PATCH', body }),
  removeUser: (id) => api(`/users/${id}`, { method: 'DELETE' }),
  saveSkill: (body) => api('/skills', { method: 'POST', body }),
  removeSkill: (name) => api(`/skills/${encodeURIComponent(name)}`, { method: 'DELETE' }),

  // Gestión de CV en PDF (máximo 5 MB)
  uploadCv: (file) => {
    const cleanName = String(file?.name || 'cv.pdf')
      .replace(/[^\w.\- ()]/g, '_')
      .slice(0, 100);
    return apiUpload('/users/me/cv', file, { 'X-File-Name': cleanName });
  },
  deleteCv: () => api('/users/me/cv', { method: 'DELETE' }),
  downloadCv: async (userId, suggestedName = 'curriculum.pdf') => {
    const { blob, disposition } = await apiBlob(`/users/${encodeURIComponent(userId)}/cv`);
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const filename = match?.[1] || suggestedName || 'curriculum.pdf';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  },
};
