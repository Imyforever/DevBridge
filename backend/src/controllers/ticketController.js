import * as S from './schemas.js';
import { validate } from '../utils/errors.js';

export function createTicketController({ ticketService }) {
  return {
    listTickets: async (req, res) => {
      const { projectId } = validate(S.listTicketsQuerySchema, req.query ?? {});
      res.json(await ticketService.listTickets(req.user, projectId || null));
    },

    createTicket: async (req, res) =>
      res.status(201).json(await ticketService.createTicket(req.user.id, validate(S.ticketSchema, req.body))),

    updateTicket: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      res.json(await ticketService.updateTicket(id, req.user, validate(S.ticketUpdateSchema, req.body)));
    },

    deleteTicket: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      await ticketService.deleteTicket(id, req.user);
      res.status(204).end();
    },

    traceTicket: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      res.json(await ticketService.traceTicket(id, req.user));
    },
  };
}
