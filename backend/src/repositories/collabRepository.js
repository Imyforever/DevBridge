import * as Q from '../cypher/collab.js';

export function createCollabRepository(db) {
  return {
    async getParticipants(id) {
      const [row] = await db.read(Q.PARTICIPANTS, { id });
      return row ?? null;
    },

    listMessages(id) {
      return db.read(Q.LIST_MESSAGES, { id });
    },

    async createMessage({ id, userId, text }) {
      const [row] = await db.write(Q.CREATE_MESSAGE, { id, userId, text });
      return row ?? null;
    },

    async rateDeveloper({ id, clientId, score, comment = '' }) {
      const [row] = await db.write(Q.RATE_DEVELOPER, {
        id,
        clientId,
        score,
        comment: comment ?? '',
      });
      return row ?? null;
    },

    async getProjectRating(id) {
      const [row] = await db.read(Q.PROJECT_RATING, { id });
      return row ?? null;
    },

    listDevReviews(devId) {
      return db.read(Q.DEV_REVIEWS, { devId });
    },

    async getCheckoutProject(id) {
      const [row] = await db.read(Q.CHECKOUT_PROJECT, { id });
      return row ?? null;
    },
  };
}
