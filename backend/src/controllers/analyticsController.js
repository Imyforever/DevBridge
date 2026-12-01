import * as S from './schemas.js';
import { validate } from '../utils/errors.js';

export function createAnalyticsController({ analyticsService, auditService }) {
  return {
    bounties: async (req, res) =>
      res.json(await analyticsService.recommendedBounties(req.user)),

    collaborative: async (req, res) =>
      res.json(await analyticsService.collaborative(req.user)),

    skillGap: async (req, res) =>
      res.json(await analyticsService.skillGap(req.user)),

    dashboard: async (_req, res) => {
      const [profit, bottlenecks, top] = await Promise.all([
        analyticsService.profitability(),
        analyticsService.bottlenecks(),
        analyticsService.topDevelopers(),
      ]);
      res.json({ profit, bottlenecks, top });
    },

    neighborhood: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      const { depth } = validate(S.neighborhoodQuerySchema, req.query ?? {});
      res.json(await analyticsService.neighborhood(id, depth));
    },

    overview: async (_req, res) =>
      res.json(await analyticsService.overview()),

    connectionPath: async (req, res) => {
      const { from, to } = validate(S.connectionPathQuerySchema, req.query ?? {});
      res.json(await analyticsService.connectionPath(from, to));
    },

    auditLog: async (req, res) => {
      const { action } = validate(S.auditQuerySchema, req.query ?? {});
      res.json(await auditService.listAudit(action || null));
    },
  };
}
