// Repositorio de bitácora de respaldos en PostgreSQL (devbridge.respaldos).
import * as SQL from '../sql/backups.js';

const toIso = (v) => (v instanceof Date ? v.toISOString() : v ?? null);

function formatBackup(row) {
  return {
    id: row.id,
    motor: row.motor,
    archivo: row.archivo ?? null,
    tamanoBytes: row.tamano_bytes === null || row.tamano_bytes === undefined ? null : Number(row.tamano_bytes),
    sha256: row.sha256 ? String(row.sha256).trim() : null,
    destino: row.destino,
    estado: row.estado,
    error: row.error ?? null,
    iniciadoEn: toIso(row.iniciado_en),
    terminadoEn: toIso(row.terminado_en),
  };
}

export function createBackupRepository(pg) {
  return {
    async create({ motor, destino = 'local' }) {
      const { rows } = await pg.query(SQL.INSERT_BACKUP, [motor, destino]);
      return formatBackup(rows[0]);
    },

    async finish({ id, archivo = null, tamanoBytes = null, sha256 = null, destino = null, estado, error = null }) {
      const { rows } = await pg.query(SQL.FINISH_BACKUP, [
        id,
        archivo,
        tamanoBytes,
        sha256,
        destino,
        estado,
        error ? String(error).slice(0, 1000) : null,
      ]);
      return rows[0] ? formatBackup(rows[0]) : null;
    },

    async list() {
      const { rows } = await pg.query(SQL.LIST_BACKUPS);
      return rows.map(formatBackup);
    },
  };
}
