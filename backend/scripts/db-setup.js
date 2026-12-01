// Aplica de forma idempotente los scripts SQL (PostgreSQL) y Cypher (Neo4j Enterprise 5).
// Uso: npm run db:setup
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import neo4j from 'neo4j-driver';
import { env } from '../src/config/env.js';
import { createPool } from '../src/config/postgres.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function sqlLiteral(val) {
  return `'${String(val).replace(/'/g, "''")}'`;
}

/** Sustituye variables de psql (:'pass_app', etc.) antes de enviar el script a pg. */
function interpolatePsqlVars(sql, vars) {
  return sql.replace(/:'([A-Za-z0-9_]+)'/g, (match, name) => {
    if (!(name in vars)) return match;
    return sqlLiteral(vars[name]);
  });
}

/** Divide un archivo .cypher en sentencias individuales por `;`, omitiendo comentarios `//`. */
function splitCypherStatements(raw) {
  const withoutComments = raw
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
  return withoutComments
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function setupPostgres(adminUrl = env.pgAdminUrl || env.pgUrl, files = ['01_esquema.sql', '02_seguridad.sql', '03_datos.sql'], label = 'PostgreSQL') {
  if (!adminUrl) {
    throw new Error('Define PG_ADMIN_URL (o PG_URL) en backend/.env para ejecutar los scripts de PostgreSQL.');
  }

  const vars = {
    pass_owner: process.env.PG_OWNER_PASSWORD || 'DevBridge_Owner_2026!',
    pass_app: process.env.PG_APP_PASSWORD || 'DevBridge_App_2026!',
    pass_analista: process.env.PG_ANALISTA_PASSWORD || 'DevBridge_Analista_2026!',
    pass_respaldo: process.env.PG_RESPALDO_PASSWORD || 'DevBridge_Respaldo_2026!',
  };

  const pool = createPool(adminUrl);
  try {
    for (const file of files) {
      const fullPath = path.join(ROOT, 'database/postgres', file);
      const raw = await fs.readFile(fullPath, 'utf8');
      const sql = interpolatePsqlVars(raw, vars);
      console.log(`[${label}] Aplicando ${file}...`);
      await pool.query(sql);
      console.log(`[${label}] OK ${file}`);
    }
  } finally {
    await pool.end();
  }
}

async function setupNeo4j() {
  const adminUser = env.neo4jAdminUser || env.neo4jUser;
  const adminPass = env.neo4jAdminPassword || env.neo4jPassword;
  if (!adminPass) {
    throw new Error('Define NEO4J_ADMIN_PASSWORD (o NEO4J_PASSWORD) en backend/.env para ejecutar los scripts de Neo4j.');
  }

  const params = {
    pass_app: process.env.NEO4J_APP_PASSWORD || env.neo4jPassword || 'DevBridge_App_2026!',
    pass_analista: process.env.NEO4J_ANALISTA_PASSWORD || 'DevBridge_Analista_2026!',
    pass_respaldo: process.env.NEO4J_BACKUP_PASSWORD || 'DevBridge_Respaldo_2026!',
  };

  const drv = neo4j.driver(env.neo4jUri, neo4j.auth.basic(adminUser, adminPass), {
    disableLosslessIntegers: true,
  });

  try {
    // 1. Primero 02_seguridad.cypher en `system` para crear la base `devbridge`, roles y usuarios
    const secPath = path.join(ROOT, 'database/neo4j/02_seguridad.cypher');
    const secStmts = splitCypherStatements(await fs.readFile(secPath, 'utf8'));
    console.log(`[Neo4j] Aplicando 02_seguridad.cypher en base 'system' (${secStmts.length} sentencias)...`);
    const sysSession = drv.session({ database: 'system' });
    try {
      for (const stmt of secStmts) {
        await sysSession.run(stmt, params);
      }
      console.log('[Neo4j] OK 02_seguridad.cypher');
    } finally {
      await sysSession.close();
    }

    // Espera breve por si la base `devbridge` acaba de crearse y está arrancando
    await new Promise((r) => setTimeout(r, 1500));

    // 2. Después 01_esquema.cypher en la base de la aplicación (`devbridge`)
    const schPath = path.join(ROOT, 'database/neo4j/01_esquema.cypher');
    const schStmts = splitCypherStatements(await fs.readFile(schPath, 'utf8'));
    console.log(`[Neo4j] Aplicando 01_esquema.cypher en base '${env.neo4jDatabase}' (${schStmts.length} sentencias)...`);
    const appSession = drv.session({ database: env.neo4jDatabase });
    try {
      for (const stmt of schStmts) {
        await appSession.run(stmt);
      }
      console.log('[Neo4j] OK 01_esquema.cypher');
    } finally {
      await appSession.close();
    }
  } finally {
    await drv.close();
  }
}

async function main() {
  const onlyPg = process.argv.includes('--postgres');
  const onlyNeo = process.argv.includes('--neo4j');

  if (!onlyNeo) {
    await setupPostgres();
    // La réplica remota recibe el mismo esquema y modelo de seguridad (los datos llegan con el respaldo)
    if (env.pgReplicaUrl) await setupPostgres(env.pgReplicaUrl, ['01_esquema.sql', '02_seguridad.sql'], 'PostgreSQL réplica');
  }
  if (!onlyPg) await setupNeo4j();

  console.log('\nConfiguración inicial de bases de datos completada.');
}

// Solo se ejecuta como CLI; restore.js importa setupPostgres para reaplicar permisos
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('Error en db:setup:', err.message);
    process.exitCode = 1;
  });
}
