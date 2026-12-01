import crypto from 'node:crypto';

/** Token aleatorio criptográficamente seguro, apto para URLs. */
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

/** Hash SHA-256: en la BD solo se guardan hashes de los tokens, nunca el token. */
export const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

/** Deriva una clave con HMAC-SHA256(secret, context). */
export const hmacSha256 = (secret, context) =>
  crypto.createHmac('sha256', String(secret)).update(String(context)).digest('hex');

// Compara cadenas en tiempo constante para evitar ataques de tiempo
export function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Mantiene tiempo constante incluso cuando las longitudes difieren
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}
