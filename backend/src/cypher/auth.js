// Sesiones, bloqueo por intentos fallidos y recuperación de contraseña.
// Modelo: (:User)-[:HAS_SESSION]->(:Session), (:User)-[:HAS_RESET]->(:PasswordReset)

export const REGISTER_FAILED_LOGIN = `
MATCH (u:User {id: $id})
SET u.failedLogins = CASE WHEN u.lockedUntil IS NOT NULL AND u.lockedUntil <= datetime()
                          THEN 1 ELSE coalesce(u.failedLogins, 0) + 1 END
SET u.lockedUntil = CASE WHEN u.failedLogins >= $maxAttempts
                         THEN datetime() + duration({minutes: $lockMinutes}) ELSE null END
RETURN u.failedLogins AS attempts, u.lockedUntil AS lockedUntil`;

export const RESET_FAILED_LOGINS = `
MATCH (u:User {id: $id})
SET u.failedLogins = 0, u.lockedUntil = null, u.lastLoginAt = datetime()`;

export const CREATE_SESSION = `
MATCH (u:User {id: $userId})
CREATE (u)-[:HAS_SESSION]->(s:Session {
  id: randomUUID(), tokenHash: $tokenHash, prevHash: null, activeRole: coalesce($activeRole, u.role),
  userAgent: $userAgent, ip: $ip,
  createdAt: datetime(), lastUsedAt: datetime(), expiresAt: datetime() + duration({days: $days}), revoked: false
})
RETURN s.id AS id`;

// Busca la sesión por el hash actual o por el anterior (para detectar reutilización)
export const FIND_SESSION = `
MATCH (u:User)-[:HAS_SESSION]->(s:Session)
WHERE s.tokenHash = $tokenHash OR s.prevHash = $tokenHash
RETURN s.id AS id, s.tokenHash = $tokenHash AS current, s.revoked AS revoked,
       s.expiresAt < datetime() AS expired, s.activeRole AS activeRole,
       u {.id, .name, .role, roles: coalesce(u.roles, [u.role]), status: coalesce(u.status, 'APPROVED'), hasCv: (u.cvFile IS NOT NULL), .cvName, .cvUploadedAt, .bio, .email} AS user`;

export const ROTATE_SESSION = `
MATCH (s:Session {id: $id})
SET s.prevHash = s.tokenHash, s.tokenHash = $tokenHash, s.activeRole = coalesce($activeRole, s.activeRole),
    s.lastUsedAt = datetime(), s.expiresAt = datetime() + duration({days: $days})`;

export const SET_SESSION_ROLE = `
MATCH (:User {id: $userId})-[:HAS_SESSION]->(s:Session {id: $sessionId})
WHERE NOT s.revoked AND s.expiresAt > datetime()
SET s.activeRole = $role, s.lastUsedAt = datetime()
RETURN s.id AS id`;

export const REVOKE_SESSION = `
MATCH (s:Session {id: $id}) SET s.revoked = true`;

export const REVOKE_ALL_SESSIONS = `
MATCH (:User {id: $userId})-[:HAS_SESSION]->(s:Session)
WHERE $exceptId IS NULL OR s.id <> $exceptId
SET s.revoked = true
RETURN count(s) AS revoked`;

export const LIST_SESSIONS = `
MATCH (:User {id: $userId})-[:HAS_SESSION]->(s:Session)
WHERE NOT s.revoked AND s.expiresAt > datetime()
RETURN s {.id, .userAgent, .ip, .createdAt, .lastUsedAt} AS session
ORDER BY s.lastUsedAt DESC
LIMIT 50`;

// Limpieza: borra sesiones vencidas o revocadas hace más de 7 días y resets vencidos
export const CLEANUP = `
CALL () {
  MATCH (s:Session) WHERE s.expiresAt < datetime() OR (s.revoked AND s.lastUsedAt < datetime() - duration({days: 7}))
  DETACH DELETE s
}
CALL () {
  MATCH (r:PasswordReset) WHERE r.expiresAt < datetime() OR r.used
  DETACH DELETE r
}`;

export const CREATE_RESET = `
MATCH (u:User {email: toLower($email)})
OPTIONAL MATCH (u)-[:HAS_RESET]->(old:PasswordReset)
DETACH DELETE old
WITH DISTINCT u
CREATE (u)-[:HAS_RESET]->(:PasswordReset {tokenHash: $tokenHash, expiresAt: datetime() + duration({minutes: 30}), used: false})
RETURN u.name AS name, u.email AS email`;

export const USE_RESET = `
MATCH (u:User)-[:HAS_RESET]->(r:PasswordReset {tokenHash: $tokenHash})
WHERE NOT r.used AND r.expiresAt > datetime()
SET r.used = true, u.passwordHash = $passwordHash, u.failedLogins = 0, u.lockedUntil = null, u.passwordChangedAt = datetime()
RETURN u.id AS id`;

export const GET_PASSWORD_HASH = `MATCH (u:User {id: $id}) RETURN u.passwordHash AS hash`;
export const SET_PASSWORD = `MATCH (u:User {id: $id}) SET u.passwordHash = $passwordHash, u.passwordChangedAt = datetime()`;
