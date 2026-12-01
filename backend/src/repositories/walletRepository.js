// Repositorio de billeteras, movimientos contables y retiros en PostgreSQL.
import * as SQL from '../sql/wallets.js';
import { insufficientBalance, mapPgError } from '../utils/errors.js';

const toNum = (v) => Number(Number(v ?? 0).toFixed(2));
const toIso = (v) => (v instanceof Date ? v.toISOString() : v ?? null);

function formatWithdrawal(row) {
  return {
    id: row.id,
    desarrolladorId: row.desarrollador_id,
    ...(row.nombre !== undefined ? { nombre: row.nombre } : {}),
    monto: toNum(row.monto),
    estado: row.estado,
    nota: row.nota ?? null,
    solicitadoEn: toIso(row.solicitado_en),
    resueltoEn: toIso(row.resuelto_en),
    ...(row.resuelto_por !== undefined ? { resueltoPor: row.resuelto_por ?? null } : {}),
  };
}

function formatDevWithdrawal(row) {
  return {
    id: row.id,
    monto: toNum(row.monto),
    estado: row.estado,
    nota: row.nota ?? null,
    solicitadoEn: toIso(row.solicitado_en),
    resueltoEn: toIso(row.resuelto_en),
  };
}

function formatMovement(row) {
  return {
    id: Number(row.id),
    tipo: row.tipo,
    monto: toNum(row.monto),
    saldoResultante: toNum(row.saldo_resultante),
    proyectoId: row.proyecto_id ?? null,
    proyectoTitulo: row.proyecto_titulo ?? null,
    creadoEn: toIso(row.creado_en),
  };
}

export function createWalletRepository(pg) {
  return {
    async ensureWallet(desarrolladorId, q = null) {
      await (q ?? pg.query)(SQL.ENSURE_WALLET, [desarrolladorId]);
    },

    async listWallets() {
      const { rows } = await pg.query(SQL.LIST_WALLETS);
      return rows.map((r) => ({
        desarrolladorId: r.desarrollador_id,
        nombre: r.nombre,
        email: r.email,
        saldo: toNum(r.saldo),
        actualizadoEn: toIso(r.actualizado_en),
      }));
    },

    async getDeveloperWallet(desarrolladorId) {
      const [walletRes, movRes, retRes] = await Promise.all([
        pg.query(SQL.GET_WALLET_BY_DEV, [desarrolladorId]),
        pg.query(SQL.LIST_MOVEMENTS_BY_DEV, [desarrolladorId]),
        pg.query(SQL.LIST_WITHDRAWALS_BY_DEV, [desarrolladorId]),
      ]);
      const wallet = walletRes.rows[0];
      return {
        saldo: toNum(wallet?.saldo ?? 0),
        movimientos: movRes.rows.map(formatMovement),
        retiros: retRes.rows.map(formatDevWithdrawal),
      };
    },

    async listWithdrawals(estado = null) {
      const { rows } = await pg.query(SQL.LIST_ALL_WITHDRAWALS, [estado || null]);
      return rows.map(formatWithdrawal);
    },

    /**
     * Solicita un retiro dentro de una transacción bloqueando la billetera con FOR UPDATE.
     * Valida que `saldo - retiros_pendientes >= monto` para impedir sobrecomprometer el saldo
     * ante solicitudes simultáneas.
     */
    async requestWithdrawal({ desarrolladorId, monto }) {
      const cleanMonto = toNum(monto);
      return pg.tx(async (q) => {
        await q(SQL.ENSURE_WALLET, [desarrolladorId]);
        const { rows: wRows } = await q(SQL.LOCK_WALLET_FOR_UPDATE, [desarrolladorId]);
        const saldo = toNum(wRows[0]?.saldo ?? 0);

        const { rows: pRows } = await q(SQL.SUM_PENDING_WITHDRAWALS, [desarrolladorId]);
        const pendiente = toNum(pRows[0]?.pendiente ?? 0);
        const disponible = toNum(saldo - pendiente);

        if (cleanMonto > disponible) {
          throw insufficientBalance(
            `Saldo disponible insuficiente (${disponible.toFixed(2)} MXN considerando retiros pendientes).`,
          );
        }

        const { rows } = await q(SQL.CREATE_WITHDRAWAL, [desarrolladorId, cleanMonto]);
        return formatDevWithdrawal(rows[0]);
      });
    },

    /**
     * Aprueba o rechaza un retiro invocando devbridge.fn_resolver_retiro (FOR UPDATE sobre
     * retiros y billeteras). Traduce SQLSTATE DB001/DB002 a 409 del contrato.
     */
    async resolveWithdrawal({ retiroId, adminId, aprobar, nota = null }) {
      try {
        return await pg.tx(async (q) => {
          const { rows } = await q(SQL.RESOLVE_WITHDRAWAL, [retiroId, adminId, Boolean(aprobar), nota]);
          return formatWithdrawal(rows[0]);
        });
      } catch (err) {
        const mapped = mapPgError(err);
        if (mapped) throw mapped;
        throw err;
      }
    },
  };
}
