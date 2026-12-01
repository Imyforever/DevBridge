// Servicio del ciclo de vida de proyectos: SOLICITUD -> PUBLICADO -> DESARROLLO -> QA -> ENTREGADO
// Coordina Neo4j (grafo de flujo y habilidades) y PostgreSQL (proyectos_fin y liquidación a billeteras).
import { badRequest, conflict, notFound, versionConflict } from '../utils/errors.js';
import { assertCanView, assertCanEdit, assertCanDelete, redact } from '../policies/projectPolicy.js';
import { assertDeveloperApproved } from '../policies/roles.js';
import { defaultUrlTokens } from '../security/urlTokens.js';

const PHASE_NAME = {
  SOLICITUD: 'Solicitud',
  PUBLICADO: 'Publicado',
  DESARROLLO: 'En desarrollo',
  QA: 'Control de calidad',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

const MAX_ACTIVE_CLAIMS = 3;

export function createProjectService({
  projectRepo,
  collabRepo = null,
  userRepo = null,
  financeRepo = null,
  dualTx = null,
  notifier = null,
  realtime = null,
  urlTokens = defaultUrlTokens,
} = {}) {
  const runTx = (fn) => {
    if (typeof projectRepo.inTx === 'function') return projectRepo.inTx(fn);
    if (typeof projectRepo.writeTx === 'function') return projectRepo.writeTx(fn);
    return fn(projectRepo);
  };

  /**
   * Ejecuta operaciones que modifican ambas bases usando dualTx cuando está disponible;
   * si las pruebas en memoria no inyectan dualTx/financeRepo, usa solo la transacción de Neo4j.
   */
  const runDual = (fn, meta = {}) => {
    if (dualTx && financeRepo && typeof projectRepo.withNeo === 'function') {
      return dualTx(({ pg, neo }) => fn({ pg, txRepo: projectRepo.withNeo(neo) }), meta);
    }
    return runTx((txRepo) => fn({ pg: null, txRepo }));
  };

  const emitNotify = async (payload) => {
    if (notifier?.notify) await notifier.notify(payload);
  };

  const emitPush = (event, data, to) => {
    if (notifier?.push) return notifier.push(event, data, to);
    if (realtime?.push) return realtime.push(event, data, to);
  };

  function attachRef(project, user) {
    if (!project || !urlTokens?.attachProjectRef) return project;
    return urlTokens.attachProjectRef(project, user);
  }

  async function ensureDeveloperApproved(devOrId, fallbackUser = null) {
    const uid = typeof devOrId === 'string' ? devOrId : devOrId?.id ?? devOrId?.sub;
    const objUser = typeof devOrId === 'object' && devOrId !== null ? devOrId : fallbackUser;
    if (userRepo?.findById && uid) {
      const dbUser = await userRepo.findById(uid);
      if (dbUser) {
        const status = dbUser.user ? dbUser.user.status : dbUser.status;
        assertDeveloperApproved({ status });
        return;
      }
    }
    if (objUser) {
      assertDeveloperApproved(objUser);
    }
  }

  async function loadProject(id) {
    const project = await projectRepo.findById(id);
    if (!project) throw notFound('Proyecto');
    return project;
  }

  async function getProject(id, user) {
    if (user?.role === 'DEVELOPER') {
      await ensureDeveloperApproved(user);
    }
    const p = await loadProject(id);
    assertCanView(p, user);
    const listPayments =
      user.role === 'DEVELOPER'
        ? null
        : financeRepo?.listProjectPayments
          ? () => financeRepo.listProjectPayments(id)
          : collabRepo?.listProjectPayments
            ? () => collabRepo.listProjectPayments(id)
            : null;
    const [timeline, deliverables, workflow, rating, payments] = await Promise.all([
      projectRepo.getTimeline ? projectRepo.getTimeline(id) : [],
      projectRepo.listDeliverables ? projectRepo.listDeliverables(id) : [],
      projectRepo.getWorkflowPath ? projectRepo.getWorkflowPath(id) : null,
      collabRepo?.getProjectRating ? collabRepo.getProjectRating(id) : null,
      listPayments ? listPayments() : [],
    ]);
    const redacted = redact(
      {
        ...p,
        timeline,
        deliverables,
        remainingPhases: workflow?.remaining ?? [],
        rating,
        payments,
      },
      user,
    );
    return attachRef(redacted, user);
  }

  async function getProjectByRef(ref, user) {
    const uid = user?.sub ?? user?.id;
    const { pid } = urlTokens.verify(ref, uid);
    return getProject(pid, user);
  }

  async function listProjects(user, { phase = null } = {}) {
    if (user?.role === 'DEVELOPER') {
      await ensureDeveloperApproved(user);
    }
    const params = { clientId: null, devId: null, phase };
    if (user.role === 'CLIENT') params.clientId = user.id;
    if (user.role === 'DEVELOPER') params.devId = user.id;
    const rows = await projectRepo.list(params);
    return rows.map((p) => attachRef(redact(p, user), user));
  }

  async function createProject(clientId, data) {
    const id = await projectRepo.create({ clientId, ...data });
    await emitNotify({
      event: 'project:new',
      data: { id, projectId: id, title: data.title },
      to: { roles: ['ADMIN'] },
      text: `Nueva solicitud: "${data.title}"`,
      link: `/projects/${id}`,
    });
    return id;
  }

  async function updateProject(id, user, data) {
    const current = await loadProject(id);
    assertCanEdit(current, user);
    const expectedVersion = data.version ?? null;
    if (expectedVersion !== null && current.version !== undefined && Number(current.version) !== Number(expectedVersion)) {
      throw versionConflict();
    }
    const updated = await projectRepo.update(id, data);
    if (!updated) {
      if (expectedVersion !== null) throw versionConflict();
      throw notFound('Proyecto');
    }
    if (data.skills) await projectRepo.replaceSkills(id, data.skills);
    // Si el proyecto ya estaba aprobado (tiene comisión) y cambió título o presupuesto, sincroniza PostgreSQL
    if (
      financeRepo?.upsertProjectFin &&
      current.commissionRate != null &&
      current.client?.id &&
      (data.title !== undefined || data.budget !== undefined)
    ) {
      await financeRepo.upsertProjectFin({
        proyectoId: id,
        clienteId: current.client.id,
        desarrolladorId: current.developer?.id ?? null,
        titulo: data.title ?? current.title,
        presupuesto: data.budget ?? current.budget,
        comisionPct: current.commissionRate,
      });
    }
    return getProject(id, user);
  }

  async function deleteProject(id, user) {
    const current = await loadProject(id);
    assertCanDelete(current, user);
    await projectRepo.remove(id);
  }

  async function transition(txRepo, id, to, by, note, version = null) {
    const moved = await txRepo.movePhase({ id, to, by, note, version });
    if (!moved) {
      const check = await txRepo.checkTransition({ id, to });
      if (!check) throw notFound('Proyecto');
      if (version !== null && check.allowed && Number(check.version ?? 1) !== Number(version)) {
        throw versionConflict();
      }
      throw badRequest(`No se puede pasar de ${check.from} a ${to}`);
    }
    return moved;
  }

  async function notifyPhase(id, to, by) {
    if (!projectRepo.getParties) return;
    const parties = await projectRepo.getParties(id);
    if (!parties) return;
    await emitNotify({
      event: 'project:update',
      data: { id, projectId: id, phase: to, title: parties.title },
      to: { userIds: [parties.clientId, parties.devId], roles: ['ADMIN'] },
      exclude: by,
      text: `"${parties.title}" pasó a ${PHASE_NAME[to]}`,
      link: `/projects/${id}`,
    });
  }

  async function movePhase(id, to, by, note, version = null) {
    await runTx((txRepo) => transition(txRepo, id, to, by, note, version));
    await notifyPhase(id, to, by);
  }

  async function approve(id, adminId, { commissionRate, specs, version = null }) {
    const row = await runDual(
      async ({ pg, txRepo }) => {
        const r = await txRepo.approve({ id, adminId, commissionRate, specs: specs ?? null, version });
        if (!r) {
          if (version !== null) {
            const check = await txRepo.checkTransition?.({ id, to: 'PUBLICADO' });
            if (check?.from === 'SOLICITUD' && Number(check.version ?? 1) !== Number(version)) {
              throw versionConflict();
            }
          }
          throw badRequest('El proyecto no existe o ya no está en fase de solicitud');
        }
        await transition(
          txRepo,
          id,
          'PUBLICADO',
          adminId,
          `Aprobado con comisión de ${Math.round(commissionRate * 100)}%`,
          version,
        );

        if (financeRepo && r.clientId) {
          if (r.clientEmail) {
            await financeRepo.upsertUser(
              { id: r.clientId, email: r.clientEmail, name: r.clientName || r.clientEmail, role: 'CLIENT' },
              pg,
            );
          }
          await financeRepo.upsertProjectFin(
            {
              proyectoId: id,
              clienteId: r.clientId,
              titulo: r.title,
              presupuesto: r.budget,
              comisionPct: commissionRate,
            },
            pg,
          );
        }
        return r;
      },
      { target: `proyecto:${id}`, userId: adminId },
    );

    await notifyPhase(id, 'PUBLICADO', adminId);
    const p = await loadProject(id);
    // El bounty "aparece" en la pantalla de los desarrolladores en ese momento
    await emitNotify({
      event: 'bounty:new',
      data: { id, projectId: id, title: p.title, netPay: row.netPay, skills: (p.skills ?? []).map((s) => s.name) },
      to: { roles: ['DEVELOPER'] },
      text: `Nuevo proyecto disponible: "${p.title}"`,
      link: `/projects/${id}`,
    });
  }

  const reject = (id, adminId, reason, version = null) =>
    movePhase(id, 'CANCELADO', adminId, reason || 'Solicitud rechazada', version);

  async function claim(id, devIdOrUser, assignedBy = undefined, actorUser = null) {
    const devId = typeof devIdOrUser === 'string' ? devIdOrUser : devIdOrUser?.id;
    const effectiveAssignedBy = assignedBy ?? devId;
    const byAdmin = effectiveAssignedBy !== devId;

    if (!byAdmin) {
      await ensureDeveloperApproved(devIdOrUser, actorUser);
    } else {
      await ensureDeveloperApproved(devId);
    }

    await runDual(
      async ({ pg, txRepo }) => {
        const dev = await txRepo.getActiveClaims(devId);
        if (!dev) throw badRequest('El usuario indicado no es un desarrollador válido');
        assertDeveloperApproved(dev);
        // Un desarrollador no puede acaparar la bolsa: máximo 3 proyectos activos por cuenta propia
        if (!byAdmin && dev.active >= MAX_ACTIVE_CLAIMS) {
          throw badRequest(`Ya tienes ${dev.active} proyectos activos. Entrega alguno antes de reclamar otro.`);
        }
        const row = await txRepo.claim({ id, devId, assignedBy: effectiveAssignedBy });
        if (!row) throw conflict('Este proyecto ya fue reclamado o no está publicado');
        await transition(
          txRepo,
          id,
          'DESARROLLO',
          effectiveAssignedBy,
          byAdmin ? 'Asignado por el administrador' : 'Reclamado por el desarrollador',
        );

        if (financeRepo) {
          if (row.devEmail) {
            await financeRepo.upsertUser(
              { id: devId, email: row.devEmail, name: row.devName || row.devEmail, role: 'DEVELOPER' },
              pg,
            );
          }
          await financeRepo.assignDeveloper({ proyectoId: id, desarrolladorId: devId }, pg);
        }
      },
      { target: `reclamo:${id}`, userId: effectiveAssignedBy },
    );

    await notifyPhase(id, 'DESARROLLO', effectiveAssignedBy);
    emitPush('bounty:claimed', { id }, { roles: ['DEVELOPER'] });
    if (byAdmin) {
      await emitNotify({
        event: 'project:assigned',
        data: { id, projectId: id },
        to: { userIds: [devId] },
        text: 'Te asignaron un proyecto nuevo',
        link: `/projects/${id}`,
      });
    }
  }

  async function submitDeliverable(projectId, devIdOrUser, { url, notes }, actorUser = null) {
    const devId = typeof devIdOrUser === 'string' ? devIdOrUser : devIdOrUser?.id;
    await ensureDeveloperApproved(devIdOrUser, actorUser);
    const deliverable = await runTx(async (txRepo) => {
      const row = await txRepo.createDeliverable({ projectId, devId, url, notes: notes ?? '' });
      if (!row) throw badRequest('Solo el desarrollador asignado puede entregar, y el proyecto debe estar en desarrollo');
      await transition(txRepo, projectId, 'QA', devId, 'Entregable enviado a control de calidad');
      return row.deliverable ?? row;
    });
    await notifyPhase(projectId, 'QA', devId);
    return deliverable;
  }

  async function pendingDeliverables(user = null) {
    const rows = await projectRepo.listPendingDeliverables();
    if (!user || !Array.isArray(rows)) return rows;
    return rows.map((r) =>
      r?.project?.id
        ? { ...r, project: attachRef(r.project, user), ref: attachRef(r.project, user).ref }
        : r,
    );
  }

  async function reviewDeliverable(id, adminId, { approved, feedback, version = null }) {
    const to = approved ? 'ENTREGADO' : 'DESARROLLO';
    const note = approved
      ? 'Control de calidad aprobado: entregado al cliente'
      : `Regresado a desarrollo: ${feedback || 'requiere cambios'}`;

    const row = await runDual(
      async ({ pg, txRepo }) => {
        const r = await txRepo.reviewDeliverable({
          id,
          status: approved ? 'APROBADO' : 'RECHAZADO',
          feedback: feedback ?? '',
          version,
        });
        if (!r) {
          if (version !== null) throw versionConflict();
          throw conflict('El entregable ya fue revisado o el proyecto no está en control de calidad');
        }
        await transition(txRepo, r.projectId, to, adminId, note, version);

        // Si el proyecto queda ENTREGADO y ya estaba PAGADO, liquida idempotentemente la billetera del dev
        if (approved && financeRepo?.liquidateProject) {
          const fin = financeRepo.getProjectFin ? await financeRepo.getProjectFin(r.projectId, pg) : null;
          if (r.paid || fin?.estado_pago === 'PAGADO') {
            await financeRepo.liquidateProject(r.projectId, pg);
          }
        }
        return r;
      },
      { target: `entregable:${id}`, userId: adminId },
    );

    await notifyPhase(row.projectId, to, adminId);
    return row.deliverable;
  }

  const matchDevelopers = (id) => projectRepo.matchDevelopers(id);

  return {
    MAX_ACTIVE_CLAIMS,
    getProject,
    getProjectByRef,
    listProjects,
    createProject,
    updateProject,
    deleteProject,
    movePhase,
    approve,
    reject,
    claim,
    submitDeliverable,
    pendingDeliverables,
    reviewDeliverable,
    matchDevelopers,
  };
}
