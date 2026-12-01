import * as U from '../cypher/users.js';

export function createUserRepository(db) {
  return {
    async findByEmail(email) {
      const [row] = await db.read(U.FIND_BY_EMAIL, { email });
      return row?.user ?? null;
    },

    async create({ name, email, passwordHash, role, status = null, company = null, bio = null }) {
      const resolvedStatus = status ?? (role === 'DEVELOPER' ? 'PENDING' : 'APPROVED');
      const [row] = await db.write(U.CREATE_USER, {
        name,
        email,
        passwordHash,
        role,
        status: resolvedStatus,
        company: company ?? null,
        bio: bio ?? null,
      });
      return row?.user ?? null;
    },

    async findById(id) {
      const [row] = await db.read(U.GET_USER, { id });
      if (!row) return null;
      return { ...row.user, skills: row.skills };
    },

    list(role = null) {
      return db.read(U.LIST_USERS, { role });
    },

    listPendingDevelopers() {
      return db.read(U.LIST_PENDING_DEVELOPERS);
    },

    async setStatus(id, { status, reason = null, adminId = null }) {
      const [row] = await db.write(U.SET_USER_STATUS, {
        id,
        status,
        reason: reason ?? null,
        adminId: adminId ?? null,
      });
      if (!row) return null;
      return { ...row.user, skills: row.skills ?? [] };
    },

    async setCv(id, { cvFile, cvName }) {
      const [row] = await db.write(U.SET_USER_CV, { id, cvFile, cvName });
      return row?.user ?? null;
    },

    async getCv(id) {
      const [row] = await db.read(U.GET_USER_CV, { id });
      return row ?? null;
    },

    async clearCv(id) {
      const [row] = await db.write(U.CLEAR_USER_CV, { id });
      return row?.user ?? null;
    },

    async update(id, data) {
      const [row] = await db.write(U.UPDATE_USER, {
        id,
        name: data.name ?? null,
        company: data.company ?? null,
        bio: data.bio ?? null,
        available: data.available ?? null,
      });
      return row?.user ?? null;
    },

    async countActiveWork(id) {
      const [row] = await db.read(U.ACTIVE_WORK, { id });
      return row?.active ?? 0;
    },

    async remove(id) {
      const [row] = await db.write(U.DELETE_USER, { id });
      return row?.deleted ?? 0;
    },

    async setSkills(id, skills) {
      await db.write(U.SET_SKILLS, { id, skills });
    },

    listSkills() {
      return db.read(U.LIST_SKILLS);
    },

    async upsertSkill({ name, category, related = [] }) {
      const [row] = await db.write(U.UPSERT_SKILL, { name, category, related });
      return row?.skill ?? null;
    },

    async deleteSkill(name) {
      const [row] = await db.write(U.DELETE_SKILL, { name });
      return row?.deleted ?? 0;
    },
  };
}
