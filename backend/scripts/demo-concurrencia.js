// Demostración de control de concurrencia sobre Neo4j y PostgreSQL.
// Uso: npm run demo:concurrencia
//
// Ejecuta tres escenarios simultáneos (Promise.allSettled) e imprime una tabla clara:
//   (a) 5 reclamos simultáneos del mismo proyecto en Neo4j -> 1 éxito, 4 conflictos (409)
//   (b) 5 retiros simultáneos en PostgreSQL que suman más que el saldo -> nunca saldo negativo
//   (c) 2 ediciones simultáneas con la misma `version` en Neo4j -> 1 éxito, 1 conflicto 409 CONFLICTO_VERSION
import crypto from 'node:crypto';
import { container } from '../src/container.js';
import { driver, read, write } from '../src/config/neo4j.js';
import { closePg, query as pgQuery } from '../src/config/postgres.js';

const { projectService, financeService } = container.services;

async function main() {
  const tag = crypto.randomBytes(3).toString('hex');
  const results = [];

  // Obtiene usuarios de demo existentes (creados con npm run seed)
  const [client] = await read("MATCH (c:Client) RETURN c.id AS id, c.name AS name, c.email AS email LIMIT 1");
  const [admin] = await read("MATCH (a:Admin) RETURN a.id AS id, a.name AS name LIMIT 1");
  const devs = await read(
    "MATCH (d:Developer) WHERE coalesce(d.status, 'APPROVED') = 'APPROVED' RETURN d.id AS id, d.name AS name, d.email AS email LIMIT 5",
  );

  if (!client || !admin || devs.length < 2) {
    throw new Error('Se requieren datos iniciales (al menos 1 cliente, 1 admin y 2+ desarrolladores). Corre primero: npm run seed');
  }

  let claimProjectId = null;
  let versionProjectId = null;
  const createdWithdrawalIds = [];
  const demoDev = devs[0];
  let initialBalance = 0;
  let balanceAdjusted = false;

  try {
    // ------------------------------------------------------------------------
    // Escenario A: 5 reclamos simultáneos del mismo proyecto en Neo4j
    // ------------------------------------------------------------------------
    claimProjectId = await projectService.createProject(client.id, {
      title: `[DEMO Concurrencia Reclamo ${tag}]`,
      description: 'Proyecto temporal para demostrar candado de escritura en Neo4j.',
      category: 'web',
      budget: 20000,
      deadline: '2027-06-01',
      skills: [],
    });
    await projectService.approve(claimProjectId, admin.id, { commissionRate: 0.2 });

    const claimAttempts = Array.from({ length: 5 }, (_, idx) => {
      const dev = devs[idx % devs.length];
      return projectService.claim(claimProjectId, dev.id, dev.id, { id: dev.id, role: 'DEVELOPER', status: 'APPROVED' });
    });
    const claimOutcomes = await Promise.allSettled(claimAttempts);
    const claimOk = claimOutcomes.filter((r) => r.status === 'fulfilled').length;
    const claim409 = claimOutcomes.filter((r) => r.status === 'rejected' && r.reason?.status === 409).length;
    results.push({
      Escenario: '(a) 5 reclamos simultáneos (Neo4j)',
      Intentos: 5,
      Exitos: claimOk,
      Conflictos_409: claim409,
      Otros_Errores: 5 - claimOk - claim409,
      Invariante: claimOk === 1 && claim409 === 4 ? 'OK (1 dueño único)' : 'REVISAR',
    });

    // ------------------------------------------------------------------------
    // Escenario B: 5 retiros simultáneos cuya suma supera el saldo (PostgreSQL FOR UPDATE)
    // ------------------------------------------------------------------------
    await pgQuery(
      `INSERT INTO devbridge.billeteras (desarrollador_id, saldo)
       VALUES ($1, 1000.00)
       ON CONFLICT (desarrollador_id) DO NOTHING`,
      [demoDev.id],
    );
    const { rows: beforeWallet } = await pgQuery(
      'SELECT saldo FROM devbridge.billeteras WHERE desarrollador_id = $1',
      [demoDev.id],
    );
    initialBalance = Number(beforeWallet[0]?.saldo ?? 0);

    // Saldo disponible = saldo - retiros que siguen en SOLICITADO (igual que valida requestWithdrawal)
    const { rows: pendingRows } = await pgQuery(
      `SELECT COALESCE(SUM(monto), 0) AS pendiente FROM devbridge.retiros
       WHERE desarrollador_id = $1 AND estado = 'SOLICITADO'`,
      [demoDev.id],
    );
    const pending = Number(pendingRows[0]?.pendiente ?? 0);

    // Garantiza al menos 1000 MXN disponibles para poder correr la demo
    const workingSaldo = initialBalance - pending >= 1000 ? initialBalance : pending + 1000;
    if (workingSaldo !== initialBalance) {
      balanceAdjusted = true;
      await pgQuery('UPDATE devbridge.billeteras SET saldo = $2 WHERE desarrollador_id = $1', [
        demoDev.id,
        workingSaldo,
      ]);
    }
    const available = workingSaldo - pending;

    // Cada retiro pide 40% del disponible (5 x 40% = 200% > disponible -> solo caben 2)
    const eachAmount = Number((available * 0.4).toFixed(2));
    const devUser = { id: demoDev.id, name: demoDev.name, email: demoDev.email, role: 'DEVELOPER', status: 'APPROVED' };

    const withdrawOutcomes = await Promise.allSettled(
      Array.from({ length: 5 }, () => financeService.requestWithdrawal(devUser, { monto: eachAmount })),
    );
    let wdOk = 0;
    let wd409 = 0;
    for (const r of withdrawOutcomes) {
      if (r.status === 'fulfilled') {
        wdOk += 1;
        createdWithdrawalIds.push(r.value.id);
      } else if (r.reason?.status === 409 && r.reason?.code === 'SALDO_INSUFICIENTE') {
        wd409 += 1;
      }
    }

    const { rows: afterWallet } = await pgQuery(
      'SELECT saldo FROM devbridge.billeteras WHERE desarrollador_id = $1',
      [demoDev.id],
    );
    const finalSaldo = Number(afterWallet[0]?.saldo ?? 0);
    results.push({
      Escenario: '(b) 5 retiros > saldo (PG FOR UPDATE)',
      Intentos: 5,
      Exitos: wdOk,
      Conflictos_409: wd409,
      Otros_Errores: 5 - wdOk - wd409,
      Invariante: finalSaldo >= 0 && wdOk * eachAmount <= available && wd409 >= 1
        ? `OK (saldo=${finalSaldo.toFixed(2)}, nunca < 0)`
        : 'REVISAR',
    });

    // ------------------------------------------------------------------------
    // Escenario C: 2 actualizaciones simultáneas con la misma `version` (bloqueo optimista)
    // ------------------------------------------------------------------------
    versionProjectId = await projectService.createProject(client.id, {
      title: `[DEMO Bloqueo Optimista ${tag}]`,
      description: 'Proyecto temporal para demostrar CONFLICTO_VERSION en Neo4j.',
      category: 'web',
      budget: 15000,
      deadline: '2027-06-01',
      skills: [],
    });
    const clientUser = { id: client.id, role: 'CLIENT' };
    const loaded = await projectService.getProject(versionProjectId, clientUser);
    const ver = loaded.version ?? 1;

    const verOutcomes = await Promise.allSettled([
      projectService.updateProject(versionProjectId, clientUser, { title: `Edit A ${tag}`, version: ver }),
      projectService.updateProject(versionProjectId, clientUser, { title: `Edit B ${tag}`, version: ver }),
    ]);
    const verOk = verOutcomes.filter((r) => r.status === 'fulfilled').length;
    const ver409 = verOutcomes.filter(
      (r) => r.status === 'rejected' && r.reason?.status === 409 && r.reason?.code === 'CONFLICTO_VERSION',
    ).length;

    results.push({
      Escenario: '(c) 2 updates misma version (Optimista)',
      Intentos: 2,
      Exitos: verOk,
      Conflictos_409: ver409,
      Otros_Errores: 2 - verOk - ver409,
      Invariante: verOk === 1 && ver409 === 1 ? 'OK (1 éxito, 1 CONFLICTO_VERSION)' : 'REVISAR',
    });

    console.log('\n=== RESULTADOS DEMO DE CONCURRENCIA (DevBridge) ===');
    console.table(results);
  } finally {
    // Limpieza de registros temporales de la demo
    if (claimProjectId) {
      await write('MATCH (p:Project {id: $id}) DETACH DELETE p', { id: claimProjectId }).catch(() => {});
      await pgQuery('DELETE FROM devbridge.proyectos_fin WHERE proyecto_id = $1', [claimProjectId]).catch(() => {});
    }
    if (versionProjectId) {
      await write('MATCH (p:Project {id: $id}) DETACH DELETE p', { id: versionProjectId }).catch(() => {});
    }
    for (const wid of createdWithdrawalIds) {
      await pgQuery(
        "UPDATE devbridge.retiros SET estado = 'RECHAZADO', nota = 'Limpieza demo concurrencia', resuelto_en = now() WHERE id = $1 AND estado = 'SOLICITADO'",
        [wid],
      ).catch(() => {});
    }
    if (balanceAdjusted) {
      await pgQuery('UPDATE devbridge.billeteras SET saldo = $2 WHERE desarrollador_id = $1', [
        demoDev.id,
        initialBalance,
      ]).catch(() => {});
    }
  }
}

main()
  .catch((err) => {
    console.error('Error en demo:concurrencia:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.allSettled([driver.close(), closePg()]);
  });
