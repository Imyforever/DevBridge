// Permisos y filtrado de montos por rol en proyectos
import { badRequest, forbidden } from '../utils/errors.js';

// Oculta budget/commissionRate al dev y netPay/commissionRate al cliente
export function redact(project, user) {
  if (user.role === 'DEVELOPER') {
    const { budget, commissionRate, ...rest } = project;
    return rest;
  }
  if (user.role === 'CLIENT') {
    const { netPay, commissionRate, ...rest } = project;
    return rest;
  }
  return project;
}

export function assertCanView(project, user) {
  if (user.role === 'ADMIN') return;
  if (user.role === 'CLIENT' && project.client?.id === user.id) return;
  if (
    user.role === 'DEVELOPER' &&
    (project.developer?.id === user.id || (project.phase?.key === 'PUBLICADO' && !project.developer))
  ) {
    return;
  }
  throw forbidden('No puedes ver este proyecto');
}

export function assertCanEdit(project, user) {
  assertCanView(project, user);
  if (user.role === 'DEVELOPER') throw forbidden();
  if (user.role === 'CLIENT' && project.phase?.key !== 'SOLICITUD') {
    throw badRequest('Solo puedes editar tu solicitud antes de que sea aprobada');
  }
}

export function assertCanDelete(project, user) {
  assertCanView(project, user);
  if (user.role === 'DEVELOPER') throw forbidden();
  if (user.role === 'CLIENT' && project.phase?.key !== 'SOLICITUD') {
    throw badRequest('Solo puedes eliminar solicitudes que aún no se aprueban');
  }
}

export function assertIsParticipant(parties, user) {
  const allowed = user.role === 'ADMIN' || parties.clientId === user.id || parties.devId === user.id;
  if (!allowed) throw forbidden('Solo los participantes del proyecto pueden ver y escribir mensajes');
}
