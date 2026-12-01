import * as A from '../cypher/auth.js';

export function createSessionRepository(db) {
  return {
    async registerFailedLogin({ id, maxAttempts, lockMinutes }) {
      const [row] = await db.write(A.REGISTER_FAILED_LOGIN, { id, maxAttempts, lockMinutes });
      return row ?? null;
    },

    async resetFailedLogins(id) {
      await db.write(A.RESET_FAILED_LOGINS, { id });
    },

    async create({ userId, tokenHash, activeRole, days, userAgent, ip }) {
      const [row] = await db.write(A.CREATE_SESSION, {
        userId,
        tokenHash,
        activeRole,
        days,
        userAgent,
        ip,
      });
      return row;
    },

    async findByTokenHash(tokenHash) {
      const [row] = await db.read(A.FIND_SESSION, { tokenHash });
      return row ?? null;
    },

    async rotate({ id, tokenHash, activeRole, days }) {
      await db.write(A.ROTATE_SESSION, { id, tokenHash, activeRole, days });
    },

    async setRole({ userId, sessionId, role }) {
      const [row] = await db.write(A.SET_SESSION_ROLE, { userId, sessionId, role });
      return row ?? null;
    },

    async revoke(id) {
      await db.write(A.REVOKE_SESSION, { id });
    },

    revokeAll(userId, exceptId = null) {
      return db.write(A.REVOKE_ALL_SESSIONS, { userId, exceptId });
    },

    listByUser(userId) {
      return db.read(A.LIST_SESSIONS, { userId });
    },

    cleanup() {
      return db.write(A.CLEANUP);
    },

    async createReset({ email, tokenHash }) {
      const [row] = await db.write(A.CREATE_RESET, { email, tokenHash });
      return row ?? null;
    },

    async useReset({ tokenHash, passwordHash }) {
      const [row] = await db.write(A.USE_RESET, { tokenHash, passwordHash });
      return row ?? null;
    },

    async getPasswordHash(id) {
      const [row] = await db.read(A.GET_PASSWORD_HASH, { id });
      return row?.hash ?? null;
    },

    async setPassword(id, passwordHash) {
      await db.write(A.SET_PASSWORD, { id, passwordHash });
    },
  };
}
