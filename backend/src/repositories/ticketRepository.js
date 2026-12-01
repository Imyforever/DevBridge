import * as Q from '../cypher/tickets.js';
import { TICKET_TRACE } from '../cypher/analytics.js';
import { PROJECT_PARTIES } from '../cypher/projects.js';

export function createTicketRepository(db) {
  return {
    async create({ clientId, projectId, title, description, severity }) {
      const [row] = await db.write(Q.CREATE_TICKET, {
        clientId,
        projectId,
        title,
        description,
        severity,
      });
      return row?.ticket ?? null;
    },

    list({ clientId = null, devId = null, projectId = null } = {}) {
      return db.read(Q.LIST_TICKETS, { clientId, devId, projectId });
    },

    async getOwnership(id) {
      const [row] = await db.read(Q.TICKET_OWNERSHIP, { id });
      return row ?? null;
    },

    async update({ id, status = null, title = null, description = null, severity = null }) {
      const [row] = await db.write(Q.UPDATE_TICKET, {
        id,
        status,
        title,
        description,
        severity,
      });
      return row?.ticket ?? null;
    },

    async remove(id) {
      const [row] = await db.write(Q.DELETE_TICKET, { id });
      return row?.deleted ?? 0;
    },

    async trace(id) {
      const [row] = await db.read(TICKET_TRACE, { id });
      return row ?? null;
    },

    async getProjectParties(projectId) {
      const [row] = await db.read(PROJECT_PARTIES, { id: projectId });
      return row ?? null;
    },
  };
}
