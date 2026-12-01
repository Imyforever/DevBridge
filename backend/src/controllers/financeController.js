// Controlador financiero y de billeteras (Admin y Desarrollador aprobado)
import * as S from './schemas.js';
import { validate } from '../utils/errors.js';

export function createFinanceController({ financeService, auditService = null }) {
  return {
    // ---------- Admin ----------
    financeSummary: async (_req, res) => {
      res.json(await financeService.getSummary());
    },

    listPayments: async (req, res) => {
      const { estado } = validate(S.paymentsQuerySchema, req.query ?? {});
      res.json(await financeService.listPayments(estado || null));
    },

    listWallets: async (_req, res) => {
      res.json(await financeService.listWallets());
    },

    listWithdrawals: async (req, res) => {
      const { estado } = validate(S.withdrawalsQuerySchema, req.query ?? {});
      res.json(await financeService.listWithdrawals(estado || null));
    },

    approveWithdrawal: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      const { nota } = validate(S.withdrawalResolveSchema, req.body ?? {});
      const retiro = await financeService.approveWithdrawal(id, req.user, nota ?? null);
      await auditService?.audit(
        req,
        'RETIRO_APROBADO',
        id,
        `$${retiro.monto.toFixed(2)} MXN${nota ? ` — ${nota}` : ''}`,
      );
      res.json({ retiro });
    },

    rejectWithdrawal: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      const { nota } = validate(S.withdrawalResolveSchema, req.body ?? {});
      const retiro = await financeService.rejectWithdrawal(id, req.user, nota ?? null);
      await auditService?.audit(req, 'RETIRO_RECHAZADO', id, nota || 'Rechazado por administración');
      res.json({ retiro });
    },

    refundPayment: async (req, res) => {
      const { id } = validate(S.idParamSchema, req.params);
      const { motivo } = validate(S.paymentRefundSchema, req.body ?? {});
      const pago = await financeService.refundPayment(id, req.user, motivo ?? null);
      await auditService?.audit(
        req,
        'PAGO_REEMBOLSADO',
        id,
        `$${pago.monto.toFixed(2)} ${pago.moneda}${motivo ? ` — ${motivo}` : ''}`,
      );
      res.json({ pago });
    },

    // ---------- Desarrollador ----------
    getMyWallet: async (req, res) => {
      res.json(await financeService.getMyWallet(req.user));
    },

    requestWithdrawal: async (req, res) => {
      const body = validate(S.withdrawalRequestSchema, req.body);
      const retiro = await financeService.requestWithdrawal(req.user, body);
      await auditService?.audit(req, 'RETIRO_SOLICITADO', retiro.id, `$${retiro.monto.toFixed(2)} MXN`);
      res.status(201).json({ retiro });
    },
  };
}
