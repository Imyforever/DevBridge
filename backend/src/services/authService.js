// Servicio de autenticación, sesiones, rotación de refresh tokens y recuperación de contraseña
import bcrypt from 'bcryptjs';
import { badRequest, conflict, forbidden, notFound, rateLimited, unauthorized } from '../utils/errors.js';
import { randomToken as defaultRandomToken, sha256 as defaultSha256 } from '../utils/crypto.js';
import { signAccessToken as defaultSignAccessToken } from '../middlewares/auth.js';
import { normalizeUserRoles, assertHasRole, USER_STATUS } from '../policies/roles.js';

const SESSION_DAYS = 30;
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const BCRYPT_ROUNDS = 12;
export const REFRESH_COOKIE = 'db_rt';

function createCookieOptions(isProd = process.env.NODE_ENV === 'production') {
  return {
    httpOnly: true,                 // JavaScript del navegador no puede leerla (mitiga XSS)
    secure: Boolean(isProd),        // solo por HTTPS en producción
    sameSite: 'strict',             // no se envía en peticiones desde otros sitios (mitiga CSRF)
    path: '/api/auth',              // solo viaja a las rutas de autenticación
    maxAge: SESSION_DAYS * 24 * 3600 * 1000,
  };
}

export const cookieOptions = createCookieOptions();

// Hash ficticio para que el tiempo de respuesta sea igual exista o no el correo (evita enumerar usuarios)
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', BCRYPT_ROUNDS);

const publicUser = ({ passwordHash, failedLogins, lockedUntil, ...u }, preferredRole = null) =>
  normalizeUserRoles(u, preferredRole);

export function createAuthService({
  userRepo,
  sessionRepo,
  financeRepo = null,
  mailer = { sendMail: async () => {} },
  tokens = {},
  clock = { now: () => new Date() },
  appUrl = 'http://localhost:5173',
} = {}) {
  const signAccessToken = tokens.signAccessToken ?? defaultSignAccessToken;
  const randomToken = tokens.randomToken ?? defaultRandomToken;
  const sha256 = tokens.sha256 ?? defaultSha256;
  const getNow = () => (typeof clock === 'function' ? clock() : clock.now());

  async function openSession(user, meta = {}) {
    const refreshToken = randomToken(48);
    const { id } = await sessionRepo.create({
      userId: user.id,
      tokenHash: sha256(refreshToken),
      activeRole: user.role,
      days: SESSION_DAYS,
      userAgent: (meta.userAgent || '').slice(0, 200),
      ip: meta.ip || '',
    });
    return { refreshToken, accessToken: signAccessToken(user, id), sessionId: id };
  }

  async function register(data, meta = {}) {
    // El registro público nunca puede crear cuentas ADMIN
    if (!['CLIENT', 'DEVELOPER'].includes(data.role)) {
      throw forbidden('No se permite registrar ese rol');
    }
    const existing = await userRepo.findByEmail(data.email);
    if (existing) throw conflict('Ese correo ya está registrado');
    const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    const initialStatus = data.role === 'DEVELOPER' ? USER_STATUS.PENDING : USER_STATUS.APPROVED;
    const raw = await userRepo.create({
      name: data.name,
      email: data.email,
      passwordHash,
      role: data.role,
      status: initialStatus,
      company: data.company ?? null,
      bio: data.bio ?? null,
    });
    const user = publicUser({ ...raw, status: raw?.status ?? initialStatus });
    if (financeRepo?.upsertUser) {
      await financeRepo.upsertUser({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      });
    }
    return { user, ...(await openSession(user, meta)) };
  }

  async function login({ email, password }, meta = {}) {
    const u = await userRepo.findByEmail(email);
    if (u?.lockedUntil && new Date(u.lockedUntil) > getNow()) {
      throw rateLimited(
        'Cuenta bloqueada temporalmente por demasiados intentos. Intenta en unos minutos.',
        423,
      );
    }
    const ok = await bcrypt.compare(password, u?.passwordHash ?? DUMMY_HASH);
    if (!u || !ok) {
      if (u) await sessionRepo.registerFailedLogin({ id: u.id, maxAttempts: MAX_ATTEMPTS, lockMinutes: LOCK_MINUTES });
      throw unauthorized('Correo o contraseña incorrectos');
    }
    await sessionRepo.resetFailedLogins(u.id);
    const user = publicUser(u);
    return { user, ...(await openSession(user, meta)) };
  }

  // Rota el refresh token; si llega uno ya usado antes, revoca la sesión por posible robo
  async function refresh(refreshToken) {
    if (!refreshToken || typeof refreshToken !== 'string') throw unauthorized('Sin sesión');
    const s = await sessionRepo.findByTokenHash(sha256(refreshToken));
    if (!s || s.revoked || s.expired) throw unauthorized('Sesión expirada');
    if (!s.current) {
      await sessionRepo.revoke(s.id);
      throw unauthorized('Sesión cerrada por seguridad. Vuelve a iniciar sesión.');
    }
    const user = normalizeUserRoles(s.user, s.activeRole);
    const next = randomToken(48);
    await sessionRepo.rotate({
      id: s.id,
      tokenHash: sha256(next),
      activeRole: user.role,
      days: SESSION_DAYS,
    });
    return { refreshToken: next, accessToken: signAccessToken(user, s.id), user };
  }

  async function switchRole(reqUser, role) {
    if (reqUser?.role || (Array.isArray(reqUser?.roles) && reqUser.roles.length)) {
      assertHasRole(reqUser, role);
    }
    const raw = await userRepo.findById(reqUser.id);
    if (!raw) throw notFound('Usuario');
    const baseUser = raw.user ? { ...raw.user, skills: raw.skills ?? [] } : raw;
    const user = normalizeUserRoles(baseUser, role);
    assertHasRole(user, role);
    if (reqUser.sid && sessionRepo?.setRole) {
      const s = await sessionRepo.setRole({ userId: reqUser.id, sessionId: reqUser.sid, role });
      if (!s) throw unauthorized('Sesión expirada');
    }
    return { accessToken: signAccessToken(user, reqUser.sid), user };
  }

  async function logout(refreshToken) {
    if (!refreshToken || typeof refreshToken !== 'string') return;
    const s = await sessionRepo.findByTokenHash(sha256(refreshToken));
    if (s) await sessionRepo.revoke(s.id);
  }

  const logoutAll = (userId, exceptId = null) => sessionRepo.revokeAll(userId, exceptId);
  const listSessions = (userId) => sessionRepo.listByUser(userId);

  async function changePassword(userId, sessionId, { currentPassword, newPassword }) {
    const hash = await sessionRepo.getPasswordHash(userId);
    if (!hash || !(await bcrypt.compare(currentPassword, hash))) {
      throw badRequest('La contraseña actual no es correcta');
    }
    await sessionRepo.setPassword(userId, await bcrypt.hash(newPassword, BCRYPT_ROUNDS));
    await logoutAll(userId, sessionId); // cierra las demás sesiones
  }

  // Responde igual exista o no el correo para no revelar cuentas registradas
  async function forgotPassword(email) {
    const token = randomToken(32);
    const row = await sessionRepo.createReset({ email, tokenHash: sha256(token) });
    if (!row) return;
    await mailer.sendMail({
      to: row.email,
      subject: 'Restablece tu contraseña de DevBridge',
      text: `Hola ${row.name}:\n\nPara crear una nueva contraseña entra a este enlace (vence en 30 minutos):\n${appUrl.replace(/\/$/, '')}/reset?token=${token}\n\nSi no lo pediste, ignora este correo.`,
    });
  }

  async function resetPassword({ token, password }) {
    const row = await sessionRepo.useReset({
      tokenHash: sha256(token),
      passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
    });
    if (!row) throw badRequest('El enlace no es válido o ya venció. Pide uno nuevo.');
    await logoutAll(row.id);
  }

  const cleanup = () => sessionRepo.cleanup();

  return {
    REFRESH_COOKIE,
    cookieOptions,
    register,
    login,
    refresh,
    switchRole,
    logout,
    logoutAll,
    listSessions,
    changePassword,
    forgotPassword,
    resetPassword,
    cleanup,
  };
}
