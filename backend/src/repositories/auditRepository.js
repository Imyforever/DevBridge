// Repositorio de auditoría migrado a PostgreSQL (tabla append-only devbridge.auditoria).
// Mantiene la misma interfaz { log, list } y compatibilidad con la forma del contrato API.
import * as SQL from '../sql/audit.js';

const toIso = (v) => (v instanceof Date ? v.toISOString() : v ?? null);

function formatAuditRow(row) {
  const ev = {
    id: String(row.id),
    action: row.accion,
    target: row.objetivo ?? '',
    detail: row.detalle ?? '',
    ip: row.ip ?? '',
    at: toIso(row.creado_en),
    actor: row.actor || 'sistema',
  };
  // Incluye propiedades planas (contrato API) y alias `event` (compatibilidad con AdminAuditTab existente)
  return { ...ev, event: ev };
}

export function createAuditRepository(pg) {
  return {
    async log({ userId = null, actor = '', action, target = '', detail = '', ip = '' }) {
      await pg.query(SQL.INSERT_AUDIT, [userId || null, actor || '', action, target, detail, ip]);
    },

    async list(action = null) {
      const { rows } = await pg.query(SQL.LIST_AUDIT, [action || null]);
      return rows.map(formatAuditRow);
    },
  };
}
