// Reglas de roles, estado de aprobación y metadatos de CV
import { forbidden, pendingApproval } from '../utils/errors.js';

export const USER_STATUS = Object.freeze({
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
});

// Normaliza roles, status (APPROVED por defecto) y oculta la ruta interna cvFile
export function normalizeUserRoles(u, preferredRole = null) {
  const { cvFile, ...rest } = u;
  const roles = Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role];
  const role =
    preferredRole && roles.includes(preferredRole)
      ? preferredRole
      : roles.includes(u.role)
        ? u.role
        : roles[0];
  const status = u.status ?? USER_STATUS.APPROVED;
  const hasCv = Boolean(u.hasCv ?? cvFile);

  return {
    ...rest,
    roles,
    role,
    status,
    hasCv,
    cvName: u.cvName ?? null,
    cvUploadedAt: u.cvUploadedAt ?? null,
    bio: u.bio ?? null,
  };
}

export function assertHasRole(user, targetRole) {
  const { roles } = normalizeUserRoles(user);
  if (!roles.includes(targetRole)) {
    throw forbidden('No tienes asignado ese rol');
  }
}

export function assertDeveloperApproved(user) {
  if (!user) return;
  const status = user.status ?? USER_STATUS.APPROVED;
  if (status !== USER_STATUS.APPROVED) {
    throw pendingApproval(
      status === USER_STATUS.REJECTED
        ? 'Tu cuenta de programador no fue aprobada por el administrador.'
        : 'Tu cuenta de programador está pendiente de aprobación por un administrador.',
    );
  }
}
