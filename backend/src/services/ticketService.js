// Servicio de tickets de soporte y su trazabilidad en el grafo
import { badRequest, notFound } from '../utils/errors.js';
import {
  buildTicketUpdateParams,
  assertCanDeleteTicket,
  assertCanTraceTicket,
} from '../policies/ticketPolicy.js';
import { defaultUrlTokens } from '../security/urlTokens.js';

export function createTicketService({
  ticketRepo,
  projectRepo = null,
  notifier = null,
  urlTokens = defaultUrlTokens,
} = {}) {
  async function createTicket(clientId, data) {
    const ticket = await ticketRepo.create({ clientId, ...data });
    if (!ticket) throw badRequest('Solo puedes abrir tickets sobre tus propios proyectos');
    const parties = projectRepo?.getParties
      ? await projectRepo.getParties(data.projectId)
      : await ticketRepo.getProjectParties?.(data.projectId);
    if (notifier?.notify) {
      await notifier.notify({
        event: 'ticket:new',
        data: { id: ticket.id, projectId: data.projectId, title: data.title },
        to: { roles: ['ADMIN'], userIds: parties?.devId ? [parties.devId] : [] },
        text: `Nuevo ticket (${data.severity}): "${data.title}"`,
        link: `/projects/${data.projectId}`,
      });
    }
    return ticket;
  }

  async function listTickets(user, projectId = null) {
    const rows = await ticketRepo.list({
      clientId: user.role === 'CLIENT' ? user.id : null,
      devId: user.role === 'DEVELOPER' ? user.id : null,
      projectId,
    });
    const uid = user?.sub ?? user?.id;
    if (!Array.isArray(rows) || !uid || !urlTokens?.sign) return rows;
    return rows.map((row) =>
      row?.project?.id
        ? { ...row, project: { ...row.project, ref: urlTokens.sign({ pid: row.project.id, uid }) } }
        : row,
    );
  }

  async function ownership(id) {
    const row = await ticketRepo.getOwnership(id);
    if (!row) throw notFound('Ticket');
    return row;
  }

  async function updateTicket(id, user, data) {
    const own = await ownership(id);
    const params = buildTicketUpdateParams(id, own, user, data);
    const ticket = await ticketRepo.update(params);
    if (notifier?.notify) {
      await notifier.notify({
        event: 'ticket:update',
        data: { id, projectId: own.projectId, status: ticket.status },
        to: { userIds: [own.clientId, own.devId], roles: ['ADMIN'] },
        exclude: user.id,
        text: data.status ? `Ticket "${ticket.title}": ${ticket.status}` : null,
      });
    }
    return ticket;
  }

  async function deleteTicket(id, user) {
    const own = await ownership(id);
    assertCanDeleteTicket(own, user);
    await ticketRepo.remove(id);
  }

  async function traceTicket(id, user) {
    const row = await ticketRepo.trace(id);
    if (!row) throw notFound('Ticket');
    assertCanTraceTicket(row, user);
    return row;
  }

  return {
    createTicket,
    listTickets,
    updateTicket,
    deleteTicket,
    traceTicket,
  };
}
