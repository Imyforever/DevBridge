// Autenticación con access token (JWT corto, en memoria del navegador) y autorización por rol/estado.
// El refresh token vive en una cookie httpOnly (ver services/authService.js).
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { badRequest, forbidden, unauthorized } from '../utils/errors.js';
import { timingSafeEqualStr } from '../utils/crypto.js';
import { normalizeUserRoles } from '../policies/roles.js';

const ACCESS_TTL = '15m';
const ACCESS_ISSUER = 'devbridge';
const ACCESS_AUDIENCE = 'devbridge-web';

export function signAccessToken(user, sessionId) {
  const { role, roles, status } = normalizeUserRoles(user);
  return jwt.sign(
    { sub: user.id, role, roles, status, name: user.name, sid: sessionId },
    env.jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn: ACCESS_TTL,
      issuer: ACCESS_ISSUER,
      audience: ACCESS_AUDIENCE,
    },
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtSecret, {
    issuer: ACCESS_ISSUER,
    audience: ACCESS_AUDIENCE,
    algorithms: ['HS256'],
  });
}

export function authenticate(req, _res, next) {
  const header = req.headers?.authorization || '';
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
    return next(unauthorized('Inicia sesión para continuar'));
  }
  const rawToken = header.slice(7).trim();
  if (!rawToken || rawToken.length > 2048) {
    return next(unauthorized('Sesión expirada o inválida'));
  }
  try {
    const payload = verifyAccessToken(rawToken);
    req.user = normalizeUserRoles({
      id: payload.sub,
      sub: payload.sub,
      role: payload.role,
      roles: payload.roles,
      status: payload.status ?? 'APPROVED',
      name: payload.name,
      sid: payload.sid,
    });
    next();
  } catch {
    next(unauthorized('Sesión expirada o inválida'));
  }
}

export const requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.role) ? next() : next(forbidden());

// Además de SameSite=Strict, exige un header propio para bloquear CSRF desde otros sitios
export function requireCsrfHeader(req, _res, next) {
  const val = String(req.get?.('X-DevBridge-Client') ?? '');
  if (!timingSafeEqualStr(val, '1')) {
    return next(forbidden('Solicitud no permitida'));
  }
  next();
}

// Rechaza parámetros duplicados o anidados en req.query
export function rejectParameterPollution(req, _res, next) {
  if (req.query && typeof req.query === 'object') {
    for (const [key, value] of Object.entries(req.query)) {
      if (Array.isArray(value) || (value !== null && typeof value === 'object')) {
        return next(
          badRequest('No se permiten parámetros de consulta duplicados o compuestos', [
            { campo: key, field: key, mensaje: 'Parámetro duplicado o inválido', message: 'Parámetro duplicado o inválido' },
          ]),
        );
      }
    }
  }
  next();
}
