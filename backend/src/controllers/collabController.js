import * as S from './schemas.js';
import { validate } from '../utils/errors.js';

export function createCollabController({ collabService }) {
  return {
    listMessages: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      res.json(await collabService.listMessages(id, req.user));
    },

    postMessage: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      res
        .status(201)
        .json(await collabService.postMessage(id, req.user, validate(S.messageSchema, req.body).text));
    },

    rateDeveloper: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      res
        .status(201)
        .json(await collabService.rateDeveloper(id, req.user.id, validate(S.ratingSchema, req.body)));
    },

    checkout: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      res.json(await collabService.startCheckout(id, req.user.id));
    },

    stripeWebhook: async (req, res) => {
      await collabService.handleStripeWebhook(req.body, req.get('stripe-signature'));
      res.json({ received: true });
    },
  };
}
