// CLI de respaldo manual para PostgreSQL y Neo4j usando backupService.
// Uso: npm run backup
import { container } from '../src/container.js';
import { driver } from '../src/config/neo4j.js';
import { closePg } from '../src/config/postgres.js';

const { backupService } = container.services;

async function main() {
  console.log('Iniciando respaldo completo (PostgreSQL + Neo4j)...\n');
  const results = await backupService.runAllBackups();

  const rows = [results.postgresql, results.neo4j].map((r) => ({
    Motor: r?.motor || 'desconocido',
    Estado: r?.estado || 'ERROR',
    Archivo: r?.archivo || '-',
    Bytes: r?.tamanoBytes ?? '-',
    Destino: r?.destino || '-',
    SHA256: r?.sha256 ? `${r.sha256.slice(0, 16)}...` : '-',
    Error: r?.error || '',
  }));

  console.table(rows);

  if (results.postgresql?.estado !== 'OK' || results.neo4j?.estado !== 'OK') {
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error('Error ejecutando respaldo:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.allSettled([driver.close(), closePg()]);
  });
