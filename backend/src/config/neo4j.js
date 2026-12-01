// Driver oficial de Neo4j (singleton) y helpers para ejecutar consultas Cypher.
import neo4j from 'neo4j-driver';
import { env } from './env.js';

export const driver = neo4j.driver(env.neo4jUri, neo4j.auth.basic(env.neo4jUser, env.neo4jPassword), {
  maxConnectionPoolSize: 20,
  connectionAcquisitionTimeout: 20_000,
  disableLosslessIntegers: true, // los enteros de Neo4j llegan como Number de JS
});

/** Convierte valores del driver (nodos, relaciones, fechas, rutas) a JSON plano. */
export function toPlain(value) {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(toPlain);
  if (neo4j.isInt?.(value)) return value.toNumber();
  if (value instanceof neo4j.types.Node) return { _id: value.elementId, _labels: value.labels, ...toPlain(value.properties) };
  if (value instanceof neo4j.types.Relationship)
    return { _id: value.elementId, _type: value.type, _start: value.startNodeElementId, _end: value.endNodeElementId, ...toPlain(value.properties) };
  if (value instanceof neo4j.types.Path)
    return { start: toPlain(value.start), end: toPlain(value.end), segments: value.segments.map((s) => ({ start: toPlain(s.start), rel: toPlain(s.relationship), end: toPlain(s.end) })) };
  if (neo4j.isDateTime?.(value) || neo4j.isDate?.(value) || neo4j.isLocalDateTime?.(value)) return value.toString();
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = toPlain(v);
    return out;
  }
  return value;
}

async function run(mode, cypher, params = {}) {
  const session = driver.session({ database: env.neo4jDatabase, defaultAccessMode: mode });
  try {
    const exec = mode === neo4j.session.READ ? session.executeRead.bind(session) : session.executeWrite.bind(session);
    const result = await exec((tx) => tx.run(cypher, params));
    return result.records.map((r) => toPlain(r.toObject()));
  } finally {
    await session.close();
  }
}

/** Consulta de solo lectura (puede ir a réplicas de lectura). */
export const read = (cypher, params) => run(neo4j.session.READ, cypher, params);
/** Consulta de escritura dentro de una transacción administrada (reintentos automáticos). */
export const write = (cypher, params) => run(neo4j.session.WRITE, cypher, params);

/** Ejecuta varias consultas de escritura en una sola transacción atómica y devuelve registros planos. */
export async function writeTx(fn) {
  const session = driver.session({ database: env.neo4jDatabase, defaultAccessMode: neo4j.session.WRITE });
  try {
    return await session.executeWrite((tx) => {
      const q = async (cypher, params = {}) => {
        const result = await tx.run(cypher, params);
        return result.records.map((r) => toPlain(r.toObject()));
      };
      q.run = q;
      return fn(q, tx);
    });
  } finally {
    await session.close();
  }
}

const redactError = (msg) => String(msg ?? '').replace(/\/\/[^@\s/]+@/g, '//***@').slice(0, 300);

/** Verifica estado, edición, versión y latencia de Neo4j para /api/admin/db-status (sin contraseñas). */
export async function verifyNeo4j() {
  const start = Date.now();
  try {
    const info = await driver.getServerInfo({ database: env.neo4jDatabase });
    let version = info.agent || null;
    let edicion = null;
    try {
      const [comp] = await read(
        "CALL dbms.components() YIELD name, versions, edition WHERE name = 'Neo4j Kernel' RETURN versions[0] AS version, edition AS edicion",
      );
      if (comp) {
        version = comp.version || version;
        edicion = comp.edicion || null;
      }
    } catch {
      // Si el rol no puede invocar dbms.components(), se usa la info del handshake Bolt
    }
    return {
      ok: true,
      address: info.address || env.neo4jUri,
      edicion: edicion || 'enterprise',
      version,
      usuario: env.neo4jUser,
      latenciaMs: Date.now() - start,
    };
  } catch (err) {
    return {
      ok: false,
      address: env.neo4jUri,
      edicion: null,
      version: null,
      usuario: env.neo4jUser,
      latenciaMs: Date.now() - start,
      error: redactError(err.message),
    };
  }
}
