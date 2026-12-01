import * as S from './schemas.js';
import { fileInvalid, forbidden, validate } from '../utils/errors.js';

export function createUserController({ userService, collabService, notifier, auditService = null }) {
  return {
    // ---------- Usuarios ----------
    listUsers: async (req, res) => {
      const { role } = validate(S.listUsersQuerySchema, req.query ?? {});
      res.json(await userService.listUsers(role || null));
    },

    getMe: async (req, res) =>
      res.json(await userService.getUser(req.user.id, req.user.role)),

    getUser: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      res.json(await userService.getUser(id));
    },

    updateMe: async (req, res) => {
      const data = validate(S.userUpdateSchema, req.body);
      await userService.updateUser(req.user.id, data);
      res.json(await userService.getUser(req.user.id, req.user.role));
    },

    updateUser: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      const data = validate(S.userUpdateSchema, req.body);
      const u = await userService.updateUser(id, data);
      await auditService?.audit(req, 'USUARIO_EDITADO', u.email, JSON.stringify(data));
      res.json(u);
    },

    deleteUser: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      if (id === req.user.id) {
        throw forbidden('No puedes eliminar tu propia cuenta de administrador');
      }
      const u = await userService.getUser(id);
      await userService.deleteUser(id);
      await auditService?.audit(req, 'USUARIO_ELIMINADO', u.email);
      res.status(204).end();
    },

    setMySkills: async (req, res) =>
      res.json(await userService.setSkills(req.user.id, validate(S.skillsSchema, req.body).skills)),

    myReviews: async (req, res) => res.json(await collabService.devReviews(req.user.id)),

    // ---------- Aprobación de programadores (Admin) ----------
    listPendingDevelopers: async (req, res) =>
      res.json(await userService.listPendingDevelopers(req.user)),

    approveUser: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      const user = await userService.approveDeveloper(id, req.user);
      await auditService?.audit(req, 'PROGRAMADOR_APROBADO', user.email, `id=${user.id}`);
      res.json(user);
    },

    rejectUser: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      const body = validate(S.rejectSchema, req.body ?? {});
      const user = await userService.rejectDeveloper(id, req.user, body);
      await auditService?.audit(req, 'PROGRAMADOR_RECHAZADO', user.email, body.reason || '');
      res.json(user);
    },

    // ---------- CV en PDF ("Sobre ti") ----------
    uploadMyCv: async (req, res) => {
      const ct = String(req.get?.('content-type') ?? req.headers?.['content-type'] ?? 'application/pdf')
        .toLowerCase()
        .split(';')[0]
        .trim();
      if (ct && ct !== 'application/pdf') {
        throw fileInvalid('El archivo debe enviarse con Content-Type application/pdf');
      }
      const rawName = req.get?.('X-File-Name') ?? req.headers?.['x-file-name'] ?? 'cv.pdf';
      await userService.uploadCv(req.user.id, req.body, rawName);
      await auditService?.audit(req, 'CV_ACTUALIZADO', req.user.name);
      res.json(await userService.getUser(req.user.id, req.user.role));
    },

    deleteMyCv: async (req, res) => {
      await userService.deleteCv(req.user.id);
      await auditService?.audit(req, 'CV_ELIMINADO', req.user.name);
      res.json(await userService.getUser(req.user.id, req.user.role));
    },

    downloadUserCv: async (req, res) => {
      const { buffer, fileName } = await userService.downloadCv(req.params.id, req.user);
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
        'Content-Length': String(buffer.length),
      });
      res.status(200).send(buffer);
    },

    // ---------- Notificaciones ----------
    listNotifications: async (req, res) => {
      const [items, unread] = await Promise.all([
        notifier.list(req.user.id),
        notifier.unread(req.user.id),
      ]);
      res.json({ items, unread });
    },

    readNotifications: async (req, res) => {
      const body = validate(S.readNotificationsSchema, req.body ?? {});
      await notifier.markRead(req.user.id, body.id ?? null);
      res.status(204).end();
    },

    // ---------- Habilidades ----------
    listSkills: async (_req, res) => res.json(await userService.listSkills()),

    upsertSkill: async (req, res) => {
      const s = await userService.upsertSkill(validate(S.skillSchema, req.body));
      await auditService?.audit(req, 'HABILIDAD_GUARDADA', s?.name);
      res.status(201).json(s);
    },

    deleteSkill: async (req, res) => {
      const { name } = validate(S.skillNameParamSchema, req.params);
      await userService.deleteSkill(name);
      await auditService?.audit(req, 'HABILIDAD_ELIMINADA', name);
      res.status(204).end();
    },
  };
}
