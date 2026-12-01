// Rutas REST de la API
import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  authenticate,
  requireRole,
  requireCsrfHeader,
  rejectParameterPollution,
} from '../middlewares/auth.js';
import { ERROR_CODES, asyncHandler as h } from '../utils/errors.js';
import { subscribe as defaultSubscribe } from '../sse/hub.js';

const CLIENT = requireRole('CLIENT');
const DEV = requireRole('DEVELOPER');
const ADMIN = requireRole('ADMIN');

const limiter = (limit, windowMinutes, message) =>
  rateLimit({
    windowMs: windowMinutes * 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: message || 'Demasiadas solicitudes. Espera un momento e intenta de nuevo.',
      code: ERROR_CODES.RATE_LIMIT,
    },
  });

const authLimiter = limiter(20, 15, 'Demasiados intentos. Espera 15 minutos.');
const emailLimiter = limiter(5, 60, 'Demasiadas solicitudes de recuperación. Intenta en una hora.');
const sensitiveLimiter = limiter(30, 10); // reclamar, pagar, aprobar, escribir, subir CV

// Cuerpo binario exclusivo para la subida de CV en PDF (máximo 5 MB)
const pdfRawParser = express.raw({ type: 'application/pdf', limit: '5mb' });

export function createRouter(controllers, { subscribe = defaultSubscribe } = {}) {
  const r = Router();
  const C = controllers.authController
    ? {
        ...controllers.publicController,
        ...controllers.authController,
        ...controllers.userController,
        ...controllers.projectController,
        ...controllers.collabController,
        ...controllers.ticketController,
        ...controllers.analyticsController,
        ...controllers.financeController,
        ...controllers.backupController,
      }
    : controllers;

  // Rechaza parámetros de consulta duplicados (HPP) en todas las rutas
  r.use(rejectParameterPollution);

  // Público
  r.get('/config', h(C.config));
  r.get('/public/stats', h(C.publicStats));
  r.post('/public/estimate', h(C.estimate));
  r.get('/skills', h(C.listSkills));

  // Autenticación (las rutas de cookie exigen el encabezado anti-CSRF)
  r.post('/auth/register', authLimiter, h(C.register));
  r.post('/auth/login', authLimiter, h(C.login));
  r.post('/auth/refresh', requireCsrfHeader, h(C.refresh));
  r.post('/auth/logout', requireCsrfHeader, h(C.logout));
  r.post('/auth/forgot', emailLimiter, h(C.forgot));
  r.post('/auth/reset', authLimiter, h(C.reset));
  r.get('/events', subscribe); // SSE: se autentica con un ticket de un solo uso

  // Todo lo demás requiere sesión
  r.use(authenticate);
  r.get('/auth/me', h(C.me));
  r.post('/auth/switch-role', h(C.switchRole));
  r.get('/auth/sessions', h(C.sessions));
  r.post('/auth/logout-all', h(C.logoutAll));
  r.post('/auth/password', authLimiter, h(C.changePassword));
  r.post('/events/ticket', h(C.eventsTicket));

  // Notificaciones
  r.get('/notifications', h(C.listNotifications));
  r.post('/notifications/read', h(C.readNotifications));

  // Usuarios y CV ("Sobre ti")
  r.get('/users/me', h(C.getMe));
  r.patch('/users/me', h(C.updateMe));
  r.put('/users/me/cv', pdfRawParser, sensitiveLimiter, h(C.uploadMyCv));
  r.delete('/users/me/cv', h(C.deleteMyCv));
  r.put('/users/me/skills', DEV, h(C.setMySkills));
  r.get('/users/me/reviews', DEV, h(C.myReviews));
  r.get('/users/:id/cv', h(C.downloadUserCv));
  r.get('/users', ADMIN, h(C.listUsers));
  r.get('/users/:id', ADMIN, h(C.getUser));
  r.patch('/users/:id', ADMIN, h(C.updateUser));
  r.delete('/users/:id', ADMIN, h(C.deleteUser));

  // Administración de aprobación de programadores
  r.get('/admin/developers/pending', ADMIN, h(C.listPendingDevelopers));
  r.post('/admin/users/:id/approve', ADMIN, sensitiveLimiter, h(C.approveUser));
  r.post('/admin/users/:id/reject', ADMIN, sensitiveLimiter, h(C.rejectUser));

  // Habilidades
  r.post('/skills', ADMIN, h(C.upsertSkill));
  r.delete('/skills/:name', ADMIN, h(C.deleteSkill));

  // Proyectos y enlaces opacos (:ref)
  r.get('/projects', h(C.listProjects));
  r.post('/projects', CLIENT, sensitiveLimiter, h(C.createProject));
  r.get('/projects/by-ref/:ref', h(C.getProjectByRef));
  r.get('/projects/:id', h(C.getProject));
  r.patch('/projects/:id', h(C.updateProject));
  r.delete('/projects/:id', h(C.deleteProject));
  r.post('/projects/:id/approve', ADMIN, h(C.approveProject));
  r.post('/projects/:id/reject', ADMIN, h(C.rejectProject));
  r.post('/projects/:id/assign', ADMIN, h(C.assignProject));
  r.get('/projects/:id/matches', ADMIN, h(C.matchDevelopers));
  r.post('/projects/:id/claim', DEV, sensitiveLimiter, h(C.claimProject));
  r.post('/projects/:id/deliverables', DEV, sensitiveLimiter, h(C.submitDeliverable));
  r.post('/projects/:id/checkout', CLIENT, sensitiveLimiter, h(C.checkout));
  r.post('/projects/:id/rating', CLIENT, h(C.rateDeveloper));
  r.get('/projects/:id/messages', h(C.listMessages));
  r.post('/projects/:id/messages', sensitiveLimiter, h(C.postMessage));

  // Entregables (control de calidad)
  r.get('/deliverables/pending', ADMIN, h(C.pendingDeliverables));
  r.post('/deliverables/:id/review', ADMIN, h(C.reviewDeliverable));

  // Tickets
  r.get('/tickets', h(C.listTickets));
  r.post('/tickets', CLIENT, sensitiveLimiter, h(C.createTicket));
  r.patch('/tickets/:id', h(C.updateTicket));
  r.delete('/tickets/:id', h(C.deleteTicket));
  r.get('/tickets/:id/trace', requireRole('ADMIN', 'DEVELOPER'), h(C.traceTicket));

  // Analítica de grafo
  r.get('/analytics/bounties', DEV, h(C.bounties));
  r.get('/analytics/collaborative', DEV, h(C.collaborative));
  r.get('/analytics/skill-gap', DEV, h(C.skillGap));
  r.get('/analytics/dashboard', ADMIN, h(C.dashboard));
  r.get('/audit', ADMIN, h(C.auditLog));
  r.get('/graph/overview', ADMIN, h(C.overview));
  r.get('/graph/path', ADMIN, h(C.connectionPath));
  r.get('/graph/neighborhood/:id', ADMIN, h(C.neighborhood));

  // Finanzas y billeteras (PostgreSQL)
  if (C.financeSummary) {
    r.get('/finance/summary', ADMIN, h(C.financeSummary));
    r.get('/finance/payments', ADMIN, h(C.listPayments));
    if (C.refundPayment) {
      r.post('/finance/payments/:id/refund', ADMIN, sensitiveLimiter, h(C.refundPayment));
    }
    r.get('/finance/wallets', ADMIN, h(C.listWallets));
    r.get('/finance/withdrawals', ADMIN, h(C.listWithdrawals));
    r.post('/finance/withdrawals/:id/approve', ADMIN, sensitiveLimiter, h(C.approveWithdrawal));
    r.post('/finance/withdrawals/:id/reject', ADMIN, sensitiveLimiter, h(C.rejectWithdrawal));
    r.get('/me/wallet', DEV, h(C.getMyWallet));
    r.post('/me/withdrawals', DEV, sensitiveLimiter, h(C.requestWithdrawal));
  }

  // Respaldos y estado de conexiones (Admin)
  if (C.listBackups) {
    r.get('/admin/backups', ADMIN, h(C.listBackups));
    r.post('/admin/backups', ADMIN, sensitiveLimiter, h(C.triggerBackups));
    r.get('/admin/db-status', ADMIN, h(C.dbStatus));
  }

  return r;
}
