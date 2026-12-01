import * as Q from '../cypher/analytics.js';

export function createAnalyticsRepository(db) {
  return {
    recommendedBounties(devId) {
      return db.read(Q.RECOMMENDED_BOUNTIES, { devId });
    },

    collaborative(devId) {
      return db.read(Q.COLLABORATIVE, { devId });
    },

    skillGap(devId) {
      return db.read(Q.SKILL_GAP, { devId });
    },

    bottlenecks() {
      return db.read(Q.BOTTLENECKS);
    },

    topDevelopers() {
      return db.read(Q.TOP_DEVELOPERS);
    },

    async profitability() {
      const [row] = await db.read(Q.PROFITABILITY);
      return row ?? null;
    },

    async publicStats() {
      const [row] = await db.read(Q.PUBLIC_STATS);
      return row ?? null;
    },

    neighborhood(id, depth) {
      return db.read(Q.neighborhood(depth), { id });
    },

    overview() {
      return db.read(Q.OVERVIEW);
    },

    connectionPath(from, to) {
      return db.read(Q.CONNECTION_PATH, { from, to });
    },
  };
}
