// Prueba rápida de conexión y consultas en Neo4j y PostgreSQL.
// Uso: npm run check
import { driver, read, verifyNeo4j } from '../src/config/neo4j.js';
import { closePg, query as pgQuery, verifyPg } from '../src/config/postgres.js';
import * as A from '../src/cypher/analytics.js';

try {
  const [neo, pgStatus] = await Promise.all([verifyNeo4j(), verifyPg()]);
  if (!neo.ok) throw new Error(`Neo4j: ${neo.error}`);
  console.log(`OK Neo4j: ${neo.version} (${neo.edicion}) en ${neo.address} como ${neo.usuario} (${neo.latenciaMs} ms)`);

  if (pgStatus.ok) {
    console.log(`OK PostgreSQL: ${pgStatus.version} en ${pgStatus.host}/${pgStatus.baseDatos} como ${pgStatus.usuario} (${pgStatus.latenciaMs} ms)`);
    const { rows } = await pgQuery('SELECT * FROM devbridge.v_resumen_financiero');
    console.log('OK v_resumen_financiero:', rows[0]);
  } else {
    console.warn(`AVISO PostgreSQL no disponible: ${pgStatus.error}`);
  }

  const [dev] = await read("MATCH (d:Developer {email: 'luis@devbridge.mx'}) RETURN d.id AS id");
  const [proj] = await read("MATCH (p:Project)-[:IN_PHASE]->(:Phase {key: 'PUBLICADO'}) RETURN p.id AS id, p.title AS title LIMIT 1");
  if (!dev || !proj) throw new Error('No hay datos. Corre primero: npm run seed');
  const tests = [
    ['Matchmaking', A.MATCH_DEVELOPERS, { id: proj.id }],
    ['Bounties recomendados', A.RECOMMENDED_BOUNTIES, { devId: dev.id }],
    ['Filtrado colaborativo', A.COLLABORATIVE, { devId: dev.id }],
    ['Brecha de habilidades', A.SKILL_GAP, { devId: dev.id }],
    ['Camino del flujo', A.WORKFLOW_PATH, { id: proj.id }],
    ['Cuellos de botella', A.BOTTLENECKS, {}],
    ['Rentabilidad', A.PROFITABILITY, {}],
  ];
  for (const [name, q, params] of tests) {
    const rows = await read(q, params);
    console.log(`OK ${name}: ${rows.length} fila(s)`);
  }
} catch (e) {
  console.error('FALLÓ:', e.message);
  process.exitCode = 1;
} finally {
  await Promise.allSettled([driver.close(), closePg()]);
}
