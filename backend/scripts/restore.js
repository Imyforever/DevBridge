// CLI de restauración controlada para PostgreSQL (.dump) o Neo4j (.cypher / .cypher.gz).
// Uso: npm run restore -- --motor postgres|neo4j --archivo <ruta> --si
import path from 'node:path';
import { container } from '../src/container.js';
import { setupPostgres } from './db-setup.js';
import { driver } from '../src/config/neo4j.js';
import { closePg } from '../src/config/postgres.js';

const { backupService } = container.services;

function parseArgs(argv) {
  const out = { motor: null, archivo: null, si: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--motor') out.motor = argv[++i];
    else if (arg === '--archivo') out.archivo = argv[++i];
    else if (arg === '--si') out.si = true;
  }
  return out;
}

async function main() {
  const { motor, archivo: rutaArg, si } = parseArgs(process.argv.slice(2));
  // npm ejecuta el script dentro de backend/: la ruta se resuelve desde donde se llamó el comando
  const archivo = rutaArg ? path.resolve(process.env.INIT_CWD || process.cwd(), rutaArg) : rutaArg;

  if (!motor || !['postgres', 'postgresql', 'neo4j'].includes(motor) || !archivo) {
    console.error('Uso: npm run restore -- --motor postgres|neo4j --archivo <ruta> --si');
    process.exitCode = 1;
    return;
  }

  if (!si) {
    console.error('ADVERTENCIA: restaurar sobrescribe los datos actuales de la base destino.');
    console.error('Agrega la bandera --si para confirmar explícitamente la restauración.');
    process.exitCode = 1;
    return;
  }

  if (motor === 'postgres' || motor === 'postgresql') {
    console.log(`[PostgreSQL] Restaurando desde ${archivo}...`);
    const res = await backupService.restorePostgres({ filePath: archivo });
    // pg_restore usa --no-acl: se reaplican roles, GRANT y políticas RLS (02_seguridad.sql, idempotente)
    await setupPostgres(undefined, ['02_seguridad.sql'], 'PostgreSQL (permisos)');
    console.log(`Restauración de PostgreSQL completada: ${res.archivo}`);
  } else {
    console.log(`[Neo4j] Restaurando desde ${archivo}...`);
    const res = await backupService.restoreNeo4j({ filePath: archivo });
    console.log(`Restauración de Neo4j completada (${res.statements} sentencias): ${res.archivo}`);
  }
}

main()
  .catch((err) => {
    console.error('Error en restauración:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.allSettled([driver.close(), closePg()]);
  });
