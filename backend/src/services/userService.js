// Servicio de usuarios, aprobación de programadores, CV y habilidades
import { badRequest, fileInvalid, fileTooLarge, forbidden, notFound } from '../utils/errors.js';
import { normalizeUserRoles, USER_STATUS } from '../policies/roles.js';
import { sanitizeFileName } from '../controllers/schemas.js';
import { createInMemoryFileStorage } from '../adapters/storage/localFileStorage.js';

export const MAX_CV_BYTES = 5 * 1024 * 1024; // 5 MB
const PDF_MAGIC = '%PDF-';
const SAFE_USER_ID_REGEX = /^[A-Za-z0-9_-]{1,64}$/;

function assertSafeUserId(id) {
  if (
    typeof id !== 'string' ||
    !id ||
    id.includes('..') ||
    id.includes('/') ||
    id.includes('\\') ||
    id.includes('\0') ||
    /%2e|%2f|%5c/i.test(id) ||
    !SAFE_USER_ID_REGEX.test(id)
  ) {
    throw badRequest('Identificador de usuario inválido');
  }
}

export function createUserService({
  userRepo,
  financeRepo = null,
  fileStorage = createInMemoryFileStorage(),
  notifier = null,
}) {
  async function syncUserToPg(user) {
    if (!financeRepo?.upsertUser || !user?.id || !user?.email) return;
    await financeRepo.upsertUser({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
  }
  async function getUser(id, activeRole = null) {
    assertSafeUserId(id);
    const raw = await userRepo.findById(id);
    if (!raw) throw notFound('Usuario');
    const base = raw.user ? { ...raw.user, skills: raw.skills ?? [] } : raw;
    return normalizeUserRoles(base, activeRole);
  }

  const listUsers = (role = null) => userRepo.list(role);

  async function updateUser(id, data) {
    assertSafeUserId(id);
    const user = await userRepo.update(id, data);
    if (!user) throw notFound('Usuario');
    const normalized = normalizeUserRoles(user);
    await syncUserToPg(normalized);
    return normalized;
  }

  async function deleteUser(id) {
    assertSafeUserId(id);
    const active = await userRepo.countActiveWork(id);
    if (active > 0) {
      throw badRequest('El usuario tiene proyectos publicados, en desarrollo, en QA o entregados; no se puede eliminar');
    }
    const prevCv = await userRepo.getCv?.(id);
    const deleted = await userRepo.remove(id);
    if (!deleted) throw notFound('Usuario');
    if (financeRepo?.deleteUser) {
      await financeRepo.deleteUser(id).catch(() => {});
    }
    if (prevCv?.cvFile && fileStorage?.remove) {
      await fileStorage.remove(prevCv.cvFile).catch(() => {});
    }
  }

  async function setSkills(id, skills) {
    assertSafeUserId(id);
    await userRepo.setSkills(id, skills);
    return getUser(id);
  }

  const listSkills = () => userRepo.listSkills();

  const upsertSkill = ({ name, category, related = [] }) =>
    userRepo.upsertSkill({ name, category, related });

  async function deleteSkill(name) {
    const deleted = await userRepo.deleteSkill(name);
    if (!deleted) throw notFound('Habilidad');
  }

  // ---------- Aprobación de programadores (Admin) ----------

  async function listPendingDevelopers(actor = null) {
    if (actor && actor.role !== 'ADMIN') {
      throw forbidden('Solo el administrador puede consultar programadores pendientes');
    }
    const rows = await userRepo.listPendingDevelopers();
    return (rows ?? []).map((r) => {
      const base = r.user ? { ...r.user, skills: r.skills ?? [] } : r;
      return {
        id: base.id,
        name: base.name,
        email: base.email,
        createdAt: base.createdAt ?? null,
        bio: base.bio ?? null,
        skills: base.skills ?? [],
        hasCv: Boolean(base.hasCv ?? base.cvFile),
        cvName: base.cvName ?? null,
        cvUploadedAt: base.cvUploadedAt ?? null,
        status: base.status ?? USER_STATUS.PENDING,
      };
    });
  }

  async function approveDeveloper(id, actor) {
    assertSafeUserId(id);
    if (!actor || actor.role !== 'ADMIN') {
      throw forbidden('Solo un administrador puede aprobar programadores');
    }
    const updated = await userRepo.setStatus(id, {
      status: USER_STATUS.APPROVED,
      reason: null,
      adminId: actor.id,
    });
    if (!updated) throw notFound('Usuario');
    const user = normalizeUserRoles(updated);
    await syncUserToPg(user);
    if (notifier?.notify) {
      await notifier.notify({
        event: 'developer:approved',
        data: { id: user.id, status: USER_STATUS.APPROVED },
        to: { userIds: [user.id] },
        text: 'Tu cuenta de programador fue aprobada. Ya puedes reclamar proyectos en la bolsa.',
        link: '/dev',
      });
    }
    return user;
  }

  async function rejectDeveloper(id, actor, { reason = null } = {}) {
    assertSafeUserId(id);
    if (!actor || actor.role !== 'ADMIN') {
      throw forbidden('Solo un administrador puede rechazar programadores');
    }
    const cleanReason = reason ? String(reason).trim().slice(0, 300) : null;
    const updated = await userRepo.setStatus(id, {
      status: USER_STATUS.REJECTED,
      reason: cleanReason,
      adminId: actor.id,
    });
    if (!updated) throw notFound('Usuario');
    const user = normalizeUserRoles(updated);
    await syncUserToPg(user);
    if (notifier?.notify) {
      await notifier.notify({
        event: 'developer:rejected',
        data: { id: user.id, status: USER_STATUS.REJECTED, reason: cleanReason },
        to: { userIds: [user.id] },
        text: cleanReason
          ? `Tu solicitud de programador fue rechazada: ${cleanReason}`
          : 'Tu solicitud de programador no fue aprobada.',
        link: '/account',
      });
    }
    return user;
  }

  // ---------- Gestión de CV en PDF ----------

  async function uploadCv(userId, buffer, rawFileName = 'cv.pdf') {
    assertSafeUserId(userId);
    if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array)) {
      throw fileInvalid('El cuerpo de la petición debe ser un archivo PDF binario');
    }
    const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    if (bytes.length === 0) {
      throw fileInvalid('El archivo PDF está vacío');
    }
    if (bytes.length > MAX_CV_BYTES) {
      throw fileTooLarge('El archivo supera el límite máximo permitido de 5 MB');
    }
    if (bytes.length < PDF_MAGIC.length || bytes.subarray(0, PDF_MAGIC.length).toString('ascii') !== PDF_MAGIC) {
      throw fileInvalid('El archivo no es un PDF válido (debe iniciar con %PDF-)');
    }

    const cvName = sanitizeFileName(rawFileName);
    const prev = await userRepo.getCv?.(userId);
    const saved = await fileStorage.save(bytes);
    const key = typeof saved === 'string' ? saved : saved.key;

    const updated = await userRepo.setCv(userId, { cvFile: key, cvName });
    if (!updated) {
      await fileStorage.remove(key).catch(() => {});
      throw notFound('Usuario');
    }
    if (prev?.cvFile && prev.cvFile !== key) {
      await fileStorage.remove(prev.cvFile).catch(() => {});
    }
    return normalizeUserRoles(updated);
  }

  async function deleteCv(userId) {
    assertSafeUserId(userId);
    const prev = await userRepo.getCv?.(userId);
    if (prev?.cvFile) {
      await fileStorage.remove(prev.cvFile).catch(() => {});
    }
    const updated = await userRepo.clearCv(userId);
    if (!updated) throw notFound('Usuario');
    return normalizeUserRoles(updated);
  }

  async function downloadCv(targetUserId, requester) {
    assertSafeUserId(targetUserId);
    const requesterId = requester?.id ?? requester?.sub;
    // Solo el propio dueño o un ADMIN pueden descargar el CV; para cualquier otro responde 404
    if (!requester || (requester.role !== 'ADMIN' && requesterId !== targetUserId)) {
      throw notFound('CV');
    }
    const cv = await userRepo.getCv(targetUserId);
    if (!cv || !cv.cvFile) {
      throw notFound('CV');
    }
    const buffer = await fileStorage.read(cv.cvFile);
    if (!buffer) {
      throw notFound('CV');
    }
    return {
      buffer,
      fileName: sanitizeFileName(cv.cvName || 'cv.pdf'),
      uploadedAt: cv.cvUploadedAt ?? null,
    };
  }

  return {
    MAX_CV_BYTES,
    getUser,
    listUsers,
    updateUser,
    deleteUser,
    setSkills,
    listSkills,
    upsertSkill,
    deleteSkill,
    listPendingDevelopers,
    approveDeveloper,
    rejectDeveloper,
    uploadCv,
    deleteCv,
    downloadCv,
  };
}
