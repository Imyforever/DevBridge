import * as Q from '../cypher/projects.js';
import { MATCH_DEVELOPERS, WORKFLOW_PATH } from '../cypher/analytics.js';

const shape = (row) => ({
  ...row.project,
  client: row.client,
  phase: row.phase,
  phaseSince: row.phaseSince,
  developer: row.developer,
  claimedAt: row.claimedAt,
  skills: row.skills,
  openTickets: row.openTickets,
});

function buildOps(readFn, writeFn) {
  return {
    async findById(id) {
      const [row] = await readFn(Q.GET_PROJECT, { id });
      return row ? shape(row) : null;
    },

    async list({ clientId = null, devId = null, phase = null } = {}) {
      const rows = await readFn(Q.LIST_PROJECTS, { clientId, devId, phase });
      return rows.map(shape);
    },

    async create({ clientId, title, description, category, budget, deadline, skills = [] }) {
      const [row] = await writeFn(Q.CREATE_PROJECT, {
        clientId,
        title,
        description,
        category,
        budget,
        deadline,
        skills,
      });
      return row?.id;
    },

    async update(id, data) {
      const [row] = await writeFn(Q.UPDATE_PROJECT, {
        id,
        title: data.title ?? null,
        description: data.description ?? null,
        category: data.category ?? null,
        budget: data.budget ?? null,
        deadline: data.deadline ?? null,
        version: data.version ?? null,
      });
      return row ?? null;
    },

    async replaceSkills(id, skills) {
      await writeFn(Q.REPLACE_PROJECT_SKILLS, { id, skills });
    },

    async remove(id) {
      const [row] = await writeFn(Q.DELETE_PROJECT, { id });
      return row?.deleted ?? 0;
    },

    getTimeline(id) {
      return readFn(Q.TIMELINE, { id });
    },

    listDeliverables(projectId) {
      return readFn(Q.LIST_DELIVERABLES, { projectId });
    },

    async getWorkflowPath(id) {
      const [row] = await readFn(WORKFLOW_PATH, { id });
      return row ?? null;
    },

    async getParties(id) {
      const [row] = await readFn(Q.PROJECT_PARTIES, { id });
      return row ?? null;
    },

    async movePhase({ id, to, by, note, version = null }) {
      const [moved] = await writeFn(Q.MOVE_PHASE, { id, to, by, note, version });
      return moved ?? null;
    },

    async checkTransition({ id, to }) {
      const [check] = await readFn(Q.CHECK_TRANSITION, { id, to });
      return check ?? null;
    },

    async approve({ id, adminId, commissionRate, specs = null, version = null }) {
      const [row] = await writeFn(Q.APPROVE_PROJECT, {
        id,
        adminId,
        commissionRate,
        specs: specs ?? null,
        version,
      });
      return row ?? null;
    },

    async getActiveClaims(devId) {
      const [dev] = await writeFn(Q.ACTIVE_CLAIMS, { devId });
      return dev ?? null;
    },

    async claim({ id, devId, assignedBy }) {
      const [row] = await writeFn(Q.CLAIM_PROJECT, { id, devId, assignedBy });
      return row ?? null;
    },

    async createDeliverable({ projectId, devId, url, notes = '' }) {
      const [row] = await writeFn(Q.CREATE_DELIVERABLE, {
        projectId,
        devId,
        url,
        notes: notes ?? '',
      });
      return row ?? null;
    },

    listPendingDeliverables() {
      return readFn(Q.PENDING_DELIVERABLES);
    },

    async reviewDeliverable({ id, status, feedback = '', version = null }) {
      const [row] = await writeFn(Q.REVIEW_DELIVERABLE, {
        id,
        status,
        feedback: feedback ?? '',
        version,
      });
      return row ?? null;
    },

    async markPaid(id) {
      const [row] = await writeFn(Q.MARK_PROJECT_PAID, { id });
      return row ?? null;
    },

    async markUnpaid(id) {
      const [row] = await writeFn(Q.MARK_PROJECT_UNPAID, { id });
      return row ?? null;
    },

    matchDevelopers(id) {
      return readFn(MATCH_DEVELOPERS, { id });
    },
  };
}

export function createProjectRepository(db) {
  const ops = buildOps(db.read, db.write);
  const inTx = (fn) => db.writeTx((q) => fn(buildOps(q, q)));
  const withNeo = (q) => buildOps(q, q);
  return {
    ...ops,
    inTx,
    writeTx: inTx,
    withNeo,
  };
}
