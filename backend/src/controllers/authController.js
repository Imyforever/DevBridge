import * as S from './schemas.js';
import { validate } from '../utils/errors.js';
import { REFRESH_COOKIE as DEFAULT_COOKIE, cookieOptions as defaultCookieOptions } from '../services/authService.js';

const meta = (req) => ({ userAgent: req.get('user-agent'), ip: req.ip });

export function createAuthController({ authService, userService, auditService = null, realtime = null }) {
  const REFRESH_COOKIE = authService.REFRESH_COOKIE ?? DEFAULT_COOKIE;
  const cookieOptions = authService.cookieOptions ?? defaultCookieOptions;
  const { maxAge, ...clearOptions } = cookieOptions;

  function sendSession(res, status, { refreshToken, accessToken, user }) {
    res.cookie(REFRESH_COOKIE, refreshToken, cookieOptions);
    res.status(status).json({ accessToken, user });
  }

  return {
    register: async (req, res) =>
      sendSession(res, 201, await authService.register(validate(S.registerSchema, req.body), meta(req))),

    login: async (req, res) => {
      const body = validate(S.loginSchema, req.body);
      try {
        sendSession(res, 200, await authService.login(body, meta(req)));
      } catch (e) {
        if (e.status === 423) await auditService?.audit(req, 'CUENTA_BLOQUEADA', body.email);
        throw e;
      }
    },

    refresh: async (req, res) => {
      try {
        sendSession(res, 200, await authService.refresh(req.cookies[REFRESH_COOKIE]));
      } catch (e) {
        res.clearCookie(REFRESH_COOKIE, clearOptions);
        throw e;
      }
    },

    logout: async (req, res) => {
      await authService.logout(req.cookies[REFRESH_COOKIE]);
      res.clearCookie(REFRESH_COOKIE, clearOptions);
      res.status(204).end();
    },

    logoutAll: async (req, res) => {
      await authService.logoutAll(req.user.id);
      await auditService?.audit(req, 'SESIONES_CERRADAS', req.user.name);
      res.status(204).end();
    },

    sessions: async (req, res) => res.json(await authService.listSessions(req.user.id)),

    forgot: async (req, res) => {
      await authService.forgotPassword(validate(S.forgotSchema, req.body).email);
      res.json({ ok: true });
    },

    reset: async (req, res) => {
      await authService.resetPassword(validate(S.resetSchema, req.body));
      await auditService?.audit(req, 'CONTRASENA_RESTABLECIDA');
      res.json({ ok: true });
    },

    changePassword: async (req, res) => {
      await authService.changePassword(req.user.id, req.user.sid, validate(S.changePasswordSchema, req.body));
      await auditService?.audit(req, 'CONTRASENA_CAMBIADA', req.user.name);
      res.json({ ok: true });
    },

    switchRole: async (req, res) => {
      const { role } = validate(S.switchRoleSchema, req.body);
      res.json(await authService.switchRole(req.user, role));
    },

    me: async (req, res) => res.json(await userService.getUser(req.user.id, req.user.role)),

    eventsTicket: async (req, res) => res.json({ ticket: realtime.issueTicket(req.user) }),
  };
}
