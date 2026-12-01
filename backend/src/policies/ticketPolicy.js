// Permisos sobre tickets de soporte
import { forbidden } from '../utils/errors.js';

// Solo el cliente dueño puede editar contenido; dev asignado, admin o dueño pueden cambiar status
export function buildTicketUpdateParams(id, ownership, user, data) {
  const isOwner = user.role === 'CLIENT' && ownership.clientId === user.id;
  const isDev = user.role === 'DEVELOPER' && ownership.devId === user.id;
  if (!(isOwner || isDev || user.role === 'ADMIN')) throw forbidden();

  const params = { id, status: null, title: null, description: null, severity: null };
  if (isOwner) {
    Object.assign(params, {
      title: data.title ?? null,
      description: data.description ?? null,
      severity: data.severity ?? null,
    });
  }
  if (isDev || user.role === 'ADMIN' || isOwner) {
    params.status = data.status ?? null;
  }
  return params;
}

export function assertCanDeleteTicket(ownership, user) {
  if (!(user.role === 'ADMIN' || (user.role === 'CLIENT' && ownership.clientId === user.id))) {
    throw forbidden();
  }
}

export function assertCanTraceTicket(traceRow, user) {
  if (user?.role === 'DEVELOPER' && traceRow.developer?.id !== user.id) {
    throw forbidden();
  }
}
