import * as N from '../cypher/notifications.js';

export function createNotificationRepository(db) {
  return {
    async create({ userIds = [], roles = [], exclude = null, type, text, link = null }) {
      const [row] = await db.write(N.CREATE_NOTIFICATIONS, {
        userIds,
        roles,
        exclude,
        type,
        text,
        link,
      });
      return row?.recipients ?? [];
    },

    listByUser(userId) {
      return db.read(N.LIST_NOTIFICATIONS, { userId });
    },

    async countUnread(userId) {
      const [row] = await db.read(N.UNREAD_COUNT, { userId });
      return row?.unread ?? 0;
    },

    async markRead(userId, id = null) {
      const [row] = await db.write(N.MARK_READ, { userId, id });
      return row?.updated ?? 0;
    },

    trim() {
      return db.write(N.TRIM);
    },
  };
}
