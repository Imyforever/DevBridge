import * as S from './schemas.js';
import { validate } from '../utils/errors.js';

export function createProjectController({ projectService, auditService = null }) {
  const fresh = async (req, res) => {
    const { id } = validate(S.idParamSchema, req.params);
    res.json(await projectService.getProject(id, req.user));
  };

  return {
    listProjects: async (req, res) => {
      const { phase } = validate(S.listProjectsQuerySchema, req.query ?? {});
      res.json(await projectService.listProjects(req.user, { phase: phase || null }));
    },

    getProject: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      res.json(await projectService.getProject(id, req.user));
    },

    getProjectByRef: async (req, res) =>
      res.json(await projectService.getProjectByRef(req.params.ref, req.user)),

    createProject: async (req, res) => {
      const id = await projectService.createProject(req.user.id, validate(S.projectSchema, req.body));
      res.status(201).json(await projectService.getProject(id, req.user));
    },

    updateProject: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      res.json(await projectService.updateProject(id, req.user, validate(S.projectUpdateSchema, req.body)));
    },

    deleteProject: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      await projectService.deleteProject(id, req.user);
      await auditService?.audit(req, 'PROYECTO_ELIMINADO', id);
      res.status(204).end();
    },

    approveProject: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      const body = validate(S.approveSchema, req.body);
      await projectService.approve(id, req.user.id, body);
      await auditService?.audit(req, 'PROYECTO_APROBADO', id, `comisión ${Math.round(body.commissionRate * 100)}%`);
      await fresh(req, res);
    },

    rejectProject: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      const { reason, version } = validate(S.rejectSchema, req.body ?? {});
      await projectService.reject(id, req.user.id, reason, version ?? null);
      await auditService?.audit(req, 'PROYECTO_RECHAZADO', id, reason);
      await fresh(req, res);
    },

    claimProject: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      await projectService.claim(id, req.user.id, req.user.id, req.user);
      await fresh(req, res);
    },

    assignProject: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      const { devId } = validate(S.assignSchema, req.body);
      await projectService.claim(id, devId, req.user.id);
      await auditService?.audit(req, 'PROYECTO_ASIGNADO', id, `dev ${devId}`);
      await fresh(req, res);
    },

    matchDevelopers: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      res.json(await projectService.matchDevelopers(id));
    },

    submitDeliverable: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      res
        .status(201)
        .json(
          await projectService.submitDeliverable(
            id,
            req.user.id,
            validate(S.deliverableSchema, req.body),
            req.user,
          ),
        );
    },

    pendingDeliverables: async (req, res) =>
      res.json(await projectService.pendingDeliverables(req.user)),

    reviewDeliverable: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      const body = validate(S.reviewSchema, req.body);
      const d = await projectService.reviewDeliverable(id, req.user.id, body);
      await auditService?.audit(
        req,
        body.approved ? 'ENTREGABLE_APROBADO' : 'ENTREGABLE_RECHAZADO',
        id,
        body.feedback,
      );
      res.json(d);
    },
  };
}
