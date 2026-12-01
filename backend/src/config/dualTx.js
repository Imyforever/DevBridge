// Coordinación transaccional entre PostgreSQL y Neo4j (sin Two-Phase Commit / XA).
//
// Orden de ejecución:
//   1. Abre transacción en PostgreSQL (BEGIN).
//   2. Ejecuta dentro la transacción administrada de escritura en Neo4j (writeTx).
//   3. Si Neo4j o cualquier paso falla antes de confirmar Neo4j -> ROLLBACK en PostgreSQL
//      (ambas bases quedan limpias y consistentes).
//   4. Una vez confirmada Neo4j, ejecuta COMMIT en PostgreSQL.
//   5. Limitación sin 2PC: si Neo4j ya confirmó y el COMMIT final de PostgreSQL falla por
//      corte de red o fallo del nodo, no existe rollback distribuido automático en Neo4j.
//      En ese caso se registra un evento crítico `INCONSISTENCIA_DUAL` en `devbridge.auditoria`
//      (usando una conexión nueva) para conciliación operativa y se relanza el error.
import { pool as defaultPool } from './postgres.js';
import { writeTx as defaultWriteTx } from './neo4j.js';
import { dbUnavailable } from '../utils/errors.js';

const ALLOWED_ISOLATIONS = new Set(['READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE']);

export function createDualTx({
  pgPool = defaultPool,
  neoWriteTx = defaultWriteTx,
  auditLog = null,
} = {}) {
  return async function dualTx(fn, { isolation = 'READ COMMITTED', target = 'dualTx', userId = null } = {}) {
    if (!pgPool) {
      throw dbUnavailable('PostgreSQL no está configurado para transacciones duales.');
    }
    const iso = String(isolation || 'READ COMMITTED').toUpperCase();
    if (!ALLOWED_ISOLATIONS.has(iso)) {
      throw new Error(`Nivel de aislamiento no permitido: ${isolation}`);
    }

    const client = await pgPool.connect();
    let neoCommitted = false;

    try {
      await client.query(`BEGIN ISOLATION LEVEL ${iso}`);
      const pgQuery = (sql, params = []) => client.query(sql, params);
      pgQuery.query = pgQuery;
      pgQuery.client = client;

      const result = await neoWriteTx(async (neo) => fn({ pg: pgQuery, neo }));
      neoCommitted = true;

      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignora error secundario si la conexión ya se cerró
      }

      if (neoCommitted) {
        const detail = `Neo4j confirmó pero falló COMMIT en PostgreSQL: ${err?.message || 'error desconocido'}`.slice(0, 300);
        try {
          if (typeof auditLog === 'function') {
            await auditLog({
              userId,
              actor: 'sistema',
              action: 'INCONSISTENCIA_DUAL',
              target: String(target).slice(0, 200),
              detail,
              ip: '',
            });
          } else {
            await pgPool.query(
              `INSERT INTO devbridge.auditoria (usuario_id, actor, accion, objetivo, detalle, ip)
               VALUES ($1, 'sistema', 'INCONSISTENCIA_DUAL', $2, $3, '')`,
              [userId, String(target).slice(0, 200), detail],
            );
          }
        } catch (auditErr) {
          console.error('[INCONSISTENCIA_DUAL] No se pudo registrar en auditoría:', auditErr.message);
        }
      }

      throw err;
    } finally {
      client.release();
    }
  };
}
