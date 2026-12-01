// Repositorio financiero en PostgreSQL: usuarios espejo, proyectos_fin, pagos y liquidaciones.
import * as SQL from '../sql/finance.js';
import { ENSURE_WALLET } from '../sql/wallets.js';
import { mapPgError } from '../utils/errors.js';

const toNum = (v) => Number(Number(v ?? 0).toFixed(2));
const toIso = (v) => (v instanceof Date ? v.toISOString() : v ?? null);

function formatPayment(row) {
  return {
    id: row.id,
    proyectoId: row.proyecto_id,
    proyectoTitulo: row.proyecto_titulo,
    clienteNombre: row.cliente_nombre,
    monto: toNum(row.monto),
    moneda: String(row.moneda || 'MXN').trim(),
    estado: row.estado,
    proveedor: row.proveedor,
    creadoEn: toIso(row.creado_en),
    pagadoEn: toIso(row.pagado_en),
  };
}

function formatProjectPayment(row) {
  const payment = {
    id: row.id,
    provider: row.proveedor,
    sessionId: row.session_id,
    amount: toNum(row.monto),
    currency: String(row.moneda || 'MXN').trim(),
    status: row.estado,
    createdAt: toIso(row.creado_en),
    paidAt: toIso(row.pagado_en),
  };
  return { ...payment, payment };
}

export function createFinanceRepository(pg) {
  const exec = (q) => q ?? pg.query;

  return {
    async upsertUser({ id, email, name, role }, q = null) {
      if (!id || !email) return null;
      const resolvedRole = ['CLIENT', 'DEVELOPER', 'ADMIN'].includes(role) ? role : 'CLIENT';
      const { rows } = await exec(q)(SQL.UPSERT_USER, [id, email, name || email, resolvedRole]);
      if (resolvedRole === 'DEVELOPER') {
        await exec(q)(ENSURE_WALLET, [id]);
      }
      return rows[0] ?? null;
    },

    async deleteUser(id, q = null) {
      await exec(q)(SQL.DELETE_USER, [id]);
    },

    async upsertProjectFin(
      { proyectoId, clienteId, desarrolladorId = null, titulo, presupuesto, comisionPct },
      q = null,
    ) {
      const { rows } = await exec(q)(SQL.UPSERT_PROJECT_FIN, [
        proyectoId,
        clienteId,
        desarrolladorId,
        titulo,
        presupuesto,
        comisionPct,
      ]);
      return rows[0] ?? null;
    },

    async assignDeveloper({ proyectoId, desarrolladorId }, q = null) {
      await exec(q)(ENSURE_WALLET, [desarrolladorId]);
      const { rows } = await exec(q)(SQL.ASSIGN_PROJECT_DEV, [proyectoId, desarrolladorId]);
      return rows[0] ?? null;
    },

    async getProjectFin(proyectoId, q = null) {
      const { rows } = await exec(q)(SQL.GET_PROJECT_FIN, [proyectoId]);
      return rows[0] ?? null;
    },

    async createPayment({ proyectoId, clienteId, proveedor, sessionId, monto, moneda = 'MXN' }, q = null) {
      const { rows } = await exec(q)(SQL.CREATE_PAYMENT, [
        proyectoId,
        clienteId,
        proveedor,
        sessionId,
        monto,
        moneda,
      ]);
      return rows[0] ?? null;
    },

    async confirmPayment(sessionId, q = null) {
      const { rows } = await exec(q)(SQL.CONFIRM_PAYMENT, [sessionId]);
      const row = rows[0];
      if (!row) return null;
      return {
        pagoId: row.pago_id,
        projectId: row.proyecto_id,
        clientId: row.cliente_id,
        title: row.titulo,
        liquidado: Boolean(row.liquidado),
        paidAt: toIso(row.pagado_en),
      };
    },

    async refundPayment({ pagoId, motivo = null }, q = null) {
      try {
        const run = async (queryFn) => {
          const { rows } = await queryFn(SQL.REFUND_PAYMENT, [pagoId, motivo]);
          const row = rows[0];
          if (!row) return null;
          return {
            id: row.id,
            proyectoId: row.proyecto_id,
            clienteId: row.cliente_id,
            proveedor: row.proveedor,
            monto: toNum(row.monto),
            moneda: String(row.moneda || 'MXN').trim(),
            estado: row.estado,
            creadoEn: toIso(row.creado_en),
            pagadoEn: toIso(row.pagado_en),
          };
        };
        return q ? await run(q) : await pg.tx(run);
      } catch (err) {
        const mapped = mapPgError(err);
        if (mapped) throw mapped;
        throw err;
      }
    },

    async listProjectPayments(proyectoId) {
      const { rows } = await pg.query(SQL.LIST_PROJECT_PAYMENTS, [proyectoId]);
      return rows.map(formatProjectPayment);
    },

    async listPayments(estado = null) {
      const { rows } = await pg.query(SQL.LIST_ALL_PAYMENTS, [estado || null]);
      return rows.map(formatPayment);
    },

    async getSummary() {
      const { rows } = await pg.query(SQL.GET_FINANCE_SUMMARY);
      const r = rows[0] || {};
      return {
        ingresos: toNum(r.ingresos),
        comisiones: toNum(r.comisiones),
        pagosPendientes: toNum(r.pagos_pendientes),
        saldoBilleteras: toNum(r.saldo_billeteras),
        retirosPendientes: toNum(r.retiros_pendientes),
      };
    },

    async liquidateProject(proyectoId, q = null) {
      const { rows } = await exec(q)(SQL.LIQUIDATE_PROJECT, [proyectoId]);
      const r = rows[0];
      if (!r) return { liquidado: false, pagoNeto: 0, saldoResultante: 0 };
      return {
        liquidado: Boolean(r.liquidado),
        pagoNeto: toNum(r.pago_neto),
        saldoResultante: toNum(r.saldo_resultante),
      };
    },
  };
}
