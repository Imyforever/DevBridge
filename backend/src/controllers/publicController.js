import * as S from './schemas.js';
import { validate } from '../utils/errors.js';

export function createPublicController({ analyticsService, userService = null, paymentGateway }) {
  return {
    config: async (_req, res) =>
      res.json({ payments: paymentGateway.mode }),

    publicStats: async (_req, res) =>
      res.json(await analyticsService.publicStats()),

    estimate: async (req, res) =>
      res.json(analyticsService.estimate(validate(S.estimateSchema, req.body))),

    listSkills: async (_req, res) =>
      res.json(await userService.listSkills()),
  };
}
