// Pool oficial de PostgreSQL (pg), consultas parametrizadas y transacciones con reintento automático.
import pg from 'pg';
import { env } from './env.js';
import { dbUnavailable } from '../utils/errors.js';

const { Pool } = pg;

const ALLOWED_ISOLATIONS = new Set(['READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE']);
const RETRYABLE_SQLSTATES = new Set(['40001', '40P01']); // serialization_failure y deadlock_detected

/** Determina si la URL de PostgreSQL exige SSL (ej. Neon o sslmode=require). */
export function resolveSslConfig(connectionString) {
  if (!connectionString) return undefined;
  try {
    const parsed = new URL(connectionString);
    const sslmode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
    if (sslmode === 'disable') return false;
    // Certificado SIEMPRE validado en hosts remotos (Neon usa certificados públicos de confianza)
    const local = ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname);
    if (local && (!sslmode || sslmode === 'prefer')) return undefined;
    if (sslmode || parsed.hostname.endsWith('.neon.tech')) return { rejectUnauthorized: true };
  } catch {
    if (/sslmode=/i.test(connectionString)) return { rejectUnauthorized: true };
  }
  return undefined;
}

/** Extrae host y usuario de una URL PostgreSQL sin exponer nunca la contraseña. */
export function parsePgDisplayInfo(connectionString) {
  if (!connectionString) return { host: null, usuario: null, baseDatos: null };
  try {
    const parsed = new URL(connectionString);
    return {
      host: parsed.port ? `${parsed.hostname}:${parsed.port}` : parsed.hostname,
      usuario: decodeURIComponent(parsed.username || ''),
      baseDatos: parsed.pathname ? parsed.pathname.replace(/^\//, '') : null,
    };
  } catch {
    return { host: null, usuario: null, baseDatos: null };
  }
}

export function createPool(connectionString = env.pgUrl, extra = {}) {
  if (!connectionString) return null;
  const ssl = resolveSslConfig(connectionString);
  return new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    statement_timeout: env.pgStatementTimeoutMs,
    ...(ssl !== undefined ? { ssl } : {}),
    ...extra,
  });
}

export const pool = createPool(env.pgUrl);

if (pool) {
  pool.on('error', (err) => {
    console.error('[PostgreSQL pool]:', err.message);
  });
}

function assertPool(targetPool) {
  if (!targetPool) {
    throw dbUnavailable('PostgreSQL no está configurado (define PG_URL en backend/.env).');
  }
  return targetPool;
}

/** Ejecuta una consulta SQL parametrizada ($1, $2, ...) y devuelve { rows, rowCount }. */
export async function query(sql, params = [], targetPool = pool) {
  const activePool = assertPool(targetPool);
  return activePool.query(sql, params);
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Ejecuta un bloque dentro de una transacción PostgreSQL (BEGIN / COMMIT / ROLLBACK).
 * Reintenta automáticamente hasta `maxRetries` (3 por defecto) ante fallos transitorios
 * de serialización (`40001`) o deadlock (`40P01`).
 */
export function createTxRunner(targetPool = pool, { delayFn = wait } = {}) {
  return async function tx(fn, { isolation = 'READ COMMITTED', maxRetries = 3 } = {}) {
    const activePool = assertPool(targetPool);
    const iso = String(isolation || 'READ COMMITTED').toUpperCase();
    if (!ALLOWED_ISOLATIONS.has(iso)) {
      throw new Error(`Nivel de aislamiento no permitido: ${isolation}`);
    }

    let attempt = 0;
    while (true) {
      attempt += 1;
      const client = await activePool.connect();
      try {
        await client.query(`BEGIN ISOLATION LEVEL ${iso}`);
        const q = (sql, params = []) => client.query(sql, params);
        q.query = q;
        q.client = client;
        const result = await fn(q, client);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Si la conexión cayó, el servidor aborta la transacción automáticamente
        }
        if (RETRYABLE_SQLSTATES.has(err?.code) && attempt < maxRetries) {
          await delayFn(25 * 2 ** (attempt - 1));
          continue;
        }
        throw err;
      } finally {
        client.release();
      }
    }
  };
}

export const tx = createTxRunner(pool);

const redactError = (msg) => String(msg ?? '').replace(/\/\/[^@\s/]+@/g, '//***@').slice(0, 300);

/** Verifica la conexión a PostgreSQL para /api/admin/db-status (nunca expone contraseñas). */
export async function verifyPg(targetPool = pool, connectionString = env.pgUrl) {
  const info = parsePgDisplayInfo(connectionString);
  if (!targetPool) {
    return {
      ok: false,
      host: info.host,
      baseDatos: info.baseDatos,
      version: null,
      usuario: info.usuario,
      latenciaMs: null,
      error: 'PG_URL no está configurada',
    };
  }
  const start = Date.now();
  try {
    const { rows } = await targetPool.query(
      'SELECT current_database() AS base_datos, current_user AS usuario, version() AS version',
    );
    const row = rows[0] || {};
    const shortVersion = typeof row.version === 'string' ? row.version.split(',')[0] : row.version;
    return {
      ok: true,
      host: info.host,
      baseDatos: row.base_datos ?? info.baseDatos,
      version: shortVersion ?? null,
      usuario: row.usuario ?? info.usuario,
      latenciaMs: Date.now() - start,
    };
  } catch (err) {
    return {
      ok: false,
      host: info.host,
      baseDatos: info.baseDatos,
      version: null,
      usuario: info.usuario,
      latenciaMs: Date.now() - start,
      error: redactError(err.message),
    };
  }
}

export async function closePg() {
  if (pool) {
    await pool.end();
  }
}
