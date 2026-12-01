// Enlaces opacos para proyectos: JWT HS256 con { pid, uid } cifrados en AES-256-GCM
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { hmacSha256, timingSafeEqualStr } from '../utils/crypto.js';
import { badRequest, linkExpired, linkInvalid } from '../utils/errors.js';

const URL_TOKEN_ISSUER = 'devbridge';
const URL_TOKEN_AUDIENCE = 'devbridge-url';
const URL_TOKEN_TTL = '30d';

export function deriveUrlTokenSecret(jwtSecret) {
  return hmacSha256(jwtSecret, 'url-token');
}

export function createUrlTokenService({
  secret = undefined,
  jwtSecret = undefined,
  ttl = URL_TOKEN_TTL,
} = {}) {
  const signingSecret =
    secret && String(secret).trim().length > 0
      ? String(secret).trim()
      : jwtSecret
        ? deriveUrlTokenSecret(jwtSecret)
        : env.urlTokenSecret;
  // Llave de cifrado derivada del secreto de firma (independiente de la firma HS256)
  const encKey = crypto.createHash('sha256').update(`${signingSecret}:url-token-enc`).digest();

  // Cifra {pid, uid} con AES-256-GCM -> base64url(iv|tag|datos)
  function seal(data) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', encKey, iv);
    const enc = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64url');
  }

  function open(sealed) {
    const buf = Buffer.from(String(sealed), 'base64url');
    if (buf.length < 29) throw new Error('datos cortos');
    const decipher = crypto.createDecipheriv('aes-256-gcm', encKey, buf.subarray(0, 12));
    decipher.setAuthTag(buf.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8'));
  }

  function sign({ pid, uid }, options = {}) {
    if (!pid || !uid) {
      throw badRequest('Se requiere el identificador de proyecto y de usuario para firmar el enlace');
    }
    return jwt.sign(
      { d: seal({ pid: String(pid), uid: String(uid) }) },
      signingSecret,
      {
        algorithm: 'HS256',
        issuer: URL_TOKEN_ISSUER,
        audience: URL_TOKEN_AUDIENCE,
        expiresIn: options.expiresIn ?? ttl,
      },
    );
  }

  // Vencido -> 410 LINK_EXPIRED; alterado o de otro usuario -> 404 LINK_INVALID
  function verify(token, expectedUid) {
    if (
      typeof token !== 'string' ||
      token.length < 20 ||
      token.length > 1024 ||
      typeof expectedUid !== 'string' ||
      expectedUid.length === 0
    ) {
      throw linkInvalid();
    }

    let payload;
    try {
      const claims = jwt.verify(token, signingSecret, {
        algorithms: ['HS256'],
        issuer: URL_TOKEN_ISSUER,
        audience: URL_TOKEN_AUDIENCE,
      });
      payload = open(claims.d);
    } catch (err) {
      if (err?.name === 'TokenExpiredError') {
        throw linkExpired();
      }
      throw linkInvalid();
    }

    if (
      !payload ||
      typeof payload !== 'object' ||
      typeof payload.pid !== 'string' ||
      payload.pid.length === 0 ||
      typeof payload.uid !== 'string' ||
      payload.uid.length === 0
    ) {
      throw linkInvalid();
    }

    // Comparación en tiempo constante del usuario propietario del enlace
    if (!timingSafeEqualStr(payload.uid, String(expectedUid))) {
      throw linkInvalid();
    }

    return { pid: payload.pid, uid: payload.uid };
  }

  function attachProjectRef(project, userOrUid) {
    if (!project || typeof project !== 'object') return project;
    const uid = typeof userOrUid === 'string' ? userOrUid : userOrUid?.sub ?? userOrUid?.id;
    const pid = project.id ?? project.projectId;
    if (!pid || !uid) return project;
    return {
      ...project,
      ref: sign({ pid, uid }),
    };
  }

  return {
    sign,
    verify,
    attachProjectRef,
  };
}

export const defaultUrlTokens = createUrlTokenService();
