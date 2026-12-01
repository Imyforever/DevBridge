// Servicio de respaldo y recuperación para PostgreSQL (pg_dump/pg_restore) y Neo4j (exportación Cypher gzip + AuraDB).
// Usado tanto por POST /api/admin/backups como por backend/scripts/backup.js y restore.js.
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import cron from 'node-cron';
import neo4j from 'neo4j-driver';
import { env as defaultEnv } from '../config/env.js';
import { verifyPg as defaultVerifyPg } from '../config/postgres.js';
import { verifyNeo4j as defaultVerifyNeo4j, toPlain } from '../config/neo4j.js';

const execFileAsync = promisify(execFile);
const gzipAsync = promisify(zlib.gzip);
const gunzipAsync = promisify(zlib.gunzip);

const BATCH_SIZE = 250;
const SAFE_LABEL_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

function timestampTag(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

function cypherLiteral(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'null';
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(cypherLiteral).join(', ')}]`;
  if (typeof value === 'object') {
    const entries = Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `\`${k.replace(/`/g, '``')}\`: ${cypherLiteral(v)}`);
    return `{${entries.join(', ')}}`;
  }
  return JSON.stringify(String(value));
}

function escapeLabel(label) {
  return SAFE_LABEL_RE.test(label) ? label : `\`${String(label).replace(/`/g, '``')}\``;
}

export async function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function applyRetention(dirPath, ext, keep) {
  if (!Number.isInteger(keep) || keep < 1) return;
  try {
    const entries = await fsp.readdir(dirPath);
    const matching = entries.filter((f) => f.endsWith(ext));
    const withStats = await Promise.all(
      matching.map(async (name) => {
        const full = path.join(dirPath, name);
        const st = await fsp.stat(full);
        return { full, mtimeMs: st.mtimeMs };
      }),
    );
    withStats.sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const old of withStats.slice(keep)) {
      await fsp.unlink(old.full).catch(() => {});
    }
  } catch {
    // Si la carpeta aún no existe o está vacía, no hace nada
  }
}

async function uniquePath(dirPath, baseName, ext) {
  let candidate = path.join(dirPath, `${baseName}${ext}`);
  if (!fs.existsSync(candidate)) return candidate;
  const suffix = String(Date.now()).slice(-4);
  candidate = path.join(dirPath, `${baseName}-${suffix}${ext}`);
  return candidate;
}

/** Construye lotes de sentencias Cypher reproducibles (UNWIND) a partir de nodos y relaciones. */

// Credenciales de PostgreSQL por variables de entorno (nunca en argv, visible con ps)
function pgEnv(url) {
  const u = new URL(url);
  return {
    ...process.env,
    PGHOST: u.hostname,
    PGPORT: u.port || '5432',
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: decodeURIComponent(u.pathname.slice(1)),
    PGSSLMODE: u.searchParams.get('sslmode') || 'prefer',
  };
}

// Quita credenciales de cualquier mensaje antes de guardarlo o imprimirlo
const redact = (msg) => String(msg ?? '').replace(/\/\/[^@\s/]+@/g, '//***@').slice(0, 500);

export function buildCypherExport({ nodes = [], rels = [] }) {
  const lines = [
    '// Respaldo lógico de Neo4j — DevBridge Studios',
    `// Generado en UTC: ${new Date().toISOString()}`,
    `// Nodos: ${nodes.length} | Relaciones: ${rels.length}`,
    '',
  ];

  // Agrupa nodos por combinación de etiquetas para emitir lotes UNWIND compactos
  const byLabels = new Map();
  for (const node of nodes) {
    const labels = [...(node.labels || [])].sort();
    const key = labels.map(escapeLabel).join(':') || 'Node';
    if (!byLabels.has(key)) byLabels.set(key, []);
    byLabels.get(key).push({ _bid: node.bid, props: node.props });
  }

  for (const [labelExpr, items] of byLabels.entries()) {
    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const batch = items.slice(i, i + BATCH_SIZE);
      lines.push(
        `UNWIND ${cypherLiteral(batch)} AS row CREATE (n:${labelExpr}) SET n = row.props, n._backupId = row._bid;`,
      );
    }
  }

  // Agrupa relaciones por tipo para emitir lotes UNWIND
  const byRelType = new Map();
  for (const rel of rels) {
    const typeKey = escapeLabel(rel.type);
    if (!byRelType.has(typeKey)) byRelType.set(typeKey, []);
    byRelType.get(typeKey).push({ start: rel.start, end: rel.end, props: rel.props });
  }

  for (const [typeExpr, items] of byRelType.entries()) {
    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const batch = items.slice(i, i + BATCH_SIZE);
      lines.push(
        `UNWIND ${cypherLiteral(batch)} AS row MATCH (a {_backupId: row.start}), (b {_backupId: row.end}) CREATE (a)-[r:${typeExpr}]->(b) SET r = row.props;`,
      );
    }
  }

  // Limpia la propiedad auxiliar _backupId
  lines.push('MATCH (n) WHERE n._backupId IS NOT NULL REMOVE n._backupId;');
  return lines.join('\n');
}

export function createBackupService({
  backupRepo,
  config = defaultEnv,
  verifyPg = defaultVerifyPg,
  verifyNeo4j = defaultVerifyNeo4j,
  execCmd = execFileAsync,
  createNeoDriver = (uri, user, pass) =>
    neo4j.driver(uri, neo4j.auth.basic(user, pass), { disableLosslessIntegers: true }),
} = {}) {
  const listBackups = () => backupRepo.list();

  async function getDbStatus() {
    const [postgres, neo4jStatus] = await Promise.all([verifyPg(), verifyNeo4j()]);
    const sanitize = (status) =>
      status && typeof status === 'object' && status.error
        ? { ...status, error: redact(status.error) }
        : status;
    return { postgres: sanitize(postgres), neo4j: sanitize(neo4jStatus) };
  }

  async function exportNeo4jGraph() {
    const user = config.neo4jBackupUser || config.neo4jUser;
    const pass = config.neo4jBackupPassword || config.neo4jPassword;
    const drv = createNeoDriver(config.neo4jUri, user, pass);
    const session = drv.session({
      database: config.neo4jDatabase,
      defaultAccessMode: neo4j.session.READ,
    });
    try {
      const nodes = [];
      const elementToBid = new Map();
      let skip = 0;

      while (true) {
        const res = await session.executeRead((tx) =>
          tx.run(
            'MATCH (n) RETURN elementId(n) AS eid, labels(n) AS labels, properties(n) AS props ORDER BY eid SKIP $skip LIMIT $limit',
            { skip: neo4j.int(skip), limit: neo4j.int(BATCH_SIZE) },
          ),
        );
        if (res.records.length === 0) break;
        for (const rec of res.records) {
          const eid = rec.get('eid');
          const bid = `n${nodes.length + 1}`;
          elementToBid.set(eid, bid);
          nodes.push({
            bid,
            labels: rec.get('labels'),
            props: toPlain(rec.get('props')),
          });
        }
        skip += res.records.length;
        if (res.records.length < BATCH_SIZE) break;
      }

      const rels = [];
      skip = 0;
      while (true) {
        const res = await session.executeRead((tx) =>
          tx.run(
            'MATCH (a)-[r]->(b) RETURN elementId(a) AS startEid, elementId(b) AS endEid, type(r) AS type, properties(r) AS props ORDER BY elementId(r) SKIP $skip LIMIT $limit',
            { skip: neo4j.int(skip), limit: neo4j.int(BATCH_SIZE) },
          ),
        );
        if (res.records.length === 0) break;
        for (const rec of res.records) {
          const start = elementToBid.get(rec.get('startEid'));
          const end = elementToBid.get(rec.get('endEid'));
          if (!start || !end) continue;
          rels.push({
            start,
            end,
            type: rec.get('type'),
            props: toPlain(rec.get('props')),
          });
        }
        skip += res.records.length;
        if (res.records.length < BATCH_SIZE) break;
      }

      return { nodes, rels };
    } finally {
      await session.close();
      await drv.close();
    }
  }

  async function importGraphIntoNeo4j({ uri, user, password, database = 'neo4j', nodes, rels }) {
    const drv = createNeoDriver(uri, user, password);
    const session = drv.session({ database, defaultAccessMode: neo4j.session.WRITE });
    try {
      // Borra datos existentes en lotes para evitar OOM en Aura Free
      while (true) {
        const del = await session.executeWrite((tx) =>
          tx.run('MATCH (n) WITH n LIMIT 500 DETACH DELETE n RETURN count(*) AS deleted'),
        );
        const count = del.records[0]?.get('deleted') ?? 0;
        if (!count || count === 0) break;
      }

      // Inserta nodos agrupados por etiquetas usando UNWIND
      const byLabels = new Map();
      for (const n of nodes) {
        const labelExpr = [...(n.labels || [])].sort().map(escapeLabel).join(':') || 'Node';
        if (!byLabels.has(labelExpr)) byLabels.set(labelExpr, []);
        byLabels.get(labelExpr).push({ _bid: n.bid, props: n.props });
      }
      for (const [labelExpr, items] of byLabels.entries()) {
        for (let i = 0; i < items.length; i += BATCH_SIZE) {
          const rows = items.slice(i, i + BATCH_SIZE);
          await session.executeWrite((tx) =>
            tx.run(
              `UNWIND $rows AS row CREATE (n:${labelExpr}) SET n = row.props, n._backupId = row._bid`,
              { rows },
            ),
          );
        }
      }

      // Inserta relaciones agrupadas por tipo usando UNWIND
      const byType = new Map();
      for (const r of rels) {
        const typeExpr = escapeLabel(r.type);
        if (!byType.has(typeExpr)) byType.set(typeExpr, []);
        byType.get(typeExpr).push({ start: r.start, end: r.end, props: r.props });
      }
      for (const [typeExpr, items] of byType.entries()) {
        for (let i = 0; i < items.length; i += BATCH_SIZE) {
          const rows = items.slice(i, i + BATCH_SIZE);
          await session.executeWrite((tx) =>
            tx.run(
              `UNWIND $rows AS row MATCH (a {_backupId: row.start}), (b {_backupId: row.end}) CREATE (a)-[r:${typeExpr}]->(b) SET r = row.props`,
              { rows },
            ),
          );
        }
      }

      // Limpia la propiedad auxiliar _backupId
      await session.executeWrite((tx) =>
        tx.run('MATCH (n) WHERE n._backupId IS NOT NULL REMOVE n._backupId'),
      );
    } finally {
      await session.close();
      await drv.close();
    }
  }

  async function runPostgresBackup({ backupId = null } = {}) {
    const sourceUrl = config.pgBackupUrl || config.pgUrl;
    const hasReplica = Boolean(config.pgReplicaUrl);
    const destino = hasReplica ? 'local+pg_replica' : 'local';

    let recordId = backupId;
    if (!recordId && backupRepo?.create) {
      const created = await backupRepo.create({ motor: 'postgresql', destino });
      recordId = created.id;
    }

    try {
      if (!sourceUrl) {
        throw new Error('No se encontró PG_BACKUP_URL ni PG_URL para ejecutar pg_dump');
      }
      const outDir = path.join(config.backupDir, 'postgres');
      await fsp.mkdir(outDir, { recursive: true });
      const filePath = await uniquePath(outDir, `devbridge-${timestampTag()}`, '.dump');

      await execCmd('pg_dump', ['-Fc', '--no-owner', '--no-acl', '--enable-row-security', '-f', filePath], {
        env: pgEnv(sourceUrl),
        maxBuffer: 10 * 1024 * 1024,
      });

      const [stat, hash] = await Promise.all([fsp.stat(filePath), sha256File(filePath)]);

      if (hasReplica) {
        await execCmd(
          'pg_restore',
          ['--clean', '--if-exists', '--no-owner', '--no-acl', '-d', pgEnv(config.pgReplicaUrl).PGDATABASE, filePath],
          { env: pgEnv(config.pgReplicaUrl), maxBuffer: 10 * 1024 * 1024 },
        );
      }

      await applyRetention(outDir, '.dump', config.backupRetention);

      const relFile = path.relative(config.backupDir, filePath).replace(/\\/g, '/');
      if (recordId && backupRepo?.finish) {
        return await backupRepo.finish({
          id: recordId,
          archivo: relFile,
          tamanoBytes: stat.size,
          sha256: hash,
          destino,
          estado: 'OK',
        });
      }
      return {
        id: recordId,
        motor: 'postgresql',
        archivo: relFile,
        tamanoBytes: stat.size,
        sha256: hash,
        destino,
        estado: 'OK',
        error: null,
      };
    } catch (err) {
      if (recordId && backupRepo?.finish) {
        return await backupRepo.finish({
          id: recordId,
          destino,
          estado: 'ERROR',
          error: redact(err.message),
        });
      }
      throw err;
    }
  }

  async function runNeo4jBackup({ backupId = null } = {}) {
    const hasAura = Boolean(config.auraUri && config.auraUser && config.auraPassword);
    const destino = hasAura ? 'local+aura' : 'local';

    let recordId = backupId;
    if (!recordId && backupRepo?.create) {
      const created = await backupRepo.create({ motor: 'neo4j', destino });
      recordId = created.id;
    }

    try {
      const outDir = path.join(config.backupDir, 'neo4j');
      await fsp.mkdir(outDir, { recursive: true });
      const filePath = await uniquePath(outDir, `devbridge-${timestampTag()}`, '.cypher.gz');

      const { nodes, rels } = await exportNeo4jGraph();
      const cypherText = buildCypherExport({ nodes, rels });
      const gzBuffer = await gzipAsync(Buffer.from(cypherText, 'utf8'));
      await fsp.writeFile(filePath, gzBuffer);

      const [stat, hash] = await Promise.all([fsp.stat(filePath), sha256File(filePath)]);

      if (hasAura) {
        await importGraphIntoNeo4j({
          uri: config.auraUri,
          user: config.auraUser,
          password: config.auraPassword,
          database: config.auraDatabase || 'neo4j',
          nodes,
          rels,
        });
      }

      await applyRetention(outDir, '.cypher.gz', config.backupRetention);

      const relFile = path.relative(config.backupDir, filePath).replace(/\\/g, '/');
      if (recordId && backupRepo?.finish) {
        return await backupRepo.finish({
          id: recordId,
          archivo: relFile,
          tamanoBytes: stat.size,
          sha256: hash,
          destino,
          estado: 'OK',
        });
      }
      return {
        id: recordId,
        motor: 'neo4j',
        archivo: relFile,
        tamanoBytes: stat.size,
        sha256: hash,
        destino,
        estado: 'OK',
        error: null,
      };
    } catch (err) {
      if (recordId && backupRepo?.finish) {
        return await backupRepo.finish({
          id: recordId,
          destino,
          estado: 'ERROR',
          error: redact(err.message),
        });
      }
      throw err;
    }
  }

  /** Crea las corridas en EN_CURSO y lanza los respaldos en segundo plano (202 Accepted). */
  async function triggerBackups() {
    const pgDestino = config.pgReplicaUrl ? 'local+pg_replica' : 'local';
    const neoDestino = config.auraUri && config.auraUser && config.auraPassword ? 'local+aura' : 'local';

    const [pgRec, neoRec] = await Promise.all([
      backupRepo.create({ motor: 'postgresql', destino: pgDestino }),
      backupRepo.create({ motor: 'neo4j', destino: neoDestino }),
    ]);

    setImmediate(() => {
      Promise.allSettled([
        runPostgresBackup({ backupId: pgRec.id }),
        runNeo4jBackup({ backupId: neoRec.id }),
      ]).catch((err) => console.error('[Respaldo segundo plano]:', redact(err.message)));
    });

    return { ids: [pgRec.id, neoRec.id] };
  }

  /** Ejecuta ambos respaldos de forma síncrona (usado por CLI backup.js y cron). */
  async function runAllBackups() {
    const [pgResult, neoResult] = await Promise.allSettled([runPostgresBackup(), runNeo4jBackup()]);
    return {
      postgresql: pgResult.status === 'fulfilled' ? pgResult.value : { estado: 'ERROR', error: redact(pgResult.reason?.message) },
      neo4j: neoResult.status === 'fulfilled' ? neoResult.value : { estado: 'ERROR', error: redact(neoResult.reason?.message) },
    };
  }

  async function restorePostgres({ filePath, targetUrl = config.pgAdminUrl || config.pgUrl }) {
    if (!targetUrl) throw new Error('Define PG_ADMIN_URL o PG_URL para restaurar PostgreSQL');
    const absPath = path.resolve(filePath);
    if (!fs.existsSync(absPath)) throw new Error(`Archivo de respaldo no encontrado: ${absPath}`);
    await execCmd(
      'pg_restore',
      ['--clean', '--if-exists', '--no-owner', '--no-acl', '-d', pgEnv(targetUrl).PGDATABASE, absPath],
      { env: pgEnv(targetUrl), maxBuffer: 10 * 1024 * 1024 },
    );
    return { ok: true, archivo: absPath };
  }

  async function restoreNeo4j({
    filePath,
    targetUri = config.neo4jUri,
    targetUser = config.neo4jAdminUser || config.neo4jUser,
    targetPassword = config.neo4jAdminPassword || config.neo4jPassword,
    targetDatabase = config.neo4jDatabase,
  }) {
    const absPath = path.resolve(filePath);
    if (!fs.existsSync(absPath)) throw new Error(`Archivo de respaldo no encontrado: ${absPath}`);
    const raw = await fsp.readFile(absPath);
    const cypherText = absPath.endsWith('.gz') ? (await gunzipAsync(raw)).toString('utf8') : raw.toString('utf8');

    const statements = cypherText
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) =>
        s
          .split(/\r?\n/)
          .filter((l) => !l.trim().startsWith('//'))
          .join('\n')
          .trim(),
      )
      .filter(Boolean);

    const drv = createNeoDriver(targetUri, targetUser, targetPassword);
    const session = drv.session({ database: targetDatabase, defaultAccessMode: neo4j.session.WRITE });
    try {
      while (true) {
        const del = await session.executeWrite((tx) =>
          tx.run('MATCH (n) WITH n LIMIT 500 DETACH DELETE n RETURN count(*) AS deleted'),
        );
        const count = del.records[0]?.get('deleted') ?? 0;
        if (!count || count === 0) break;
      }
      for (const stmt of statements) {
        await session.executeWrite((tx) => tx.run(stmt));
      }
      return { ok: true, archivo: absPath, statements: statements.length };
    } finally {
      await session.close();
      await drv.close();
    }
  }

  function startScheduler() {
    if (!config.backupCron) return null;
    if (!cron.validate(config.backupCron)) {
      console.error(`[Respaldo] Expresión BACKUP_CRON inválida: "${config.backupCron}"`);
      return null;
    }
    const task = cron.schedule(config.backupCron, () => {
      console.log(`[Respaldo] Iniciando respaldo programado (${config.backupCron})...`);
      runAllBackups().catch((err) => console.error('[Respaldo programado]:', redact(err.message)));
    });
    console.log(`[Respaldo] Programación activa: ${config.backupCron}`);
    return task;
  }

  return {
    listBackups,
    getDbStatus,
    triggerBackups,
    runAllBackups,
    runPostgresBackup,
    runNeo4jBackup,
    restorePostgres,
    restoreNeo4j,
    startScheduler,
  };
}
