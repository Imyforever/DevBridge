// Script de datos iniciales (seeding) sincronizado entre Neo4j y PostgreSQL.
// Uso: npm run seed   (desde la raíz o desde /backend)
// Usa los mismos UUID deterministas que database/postgres/03_datos.sql para mantener
// integridad exacta entre el grafo (Neo4j) y la contabilidad (PostgreSQL).
import bcrypt from 'bcryptjs';
import { driver, write, read } from '../src/config/neo4j.js';
import { env } from '../src/config/env.js';
import { createPool } from '../src/config/postgres.js';
import { SCHEMA, PHASES, TRANSITIONS } from './schema.js';

export const DEMO_PASSWORD = 'Demo123!';

const SKILLS = [
  ['JavaScript', 'Lenguaje'], ['TypeScript', 'Lenguaje'], ['Python', 'Lenguaje'], ['Java', 'Lenguaje'], ['Dart', 'Lenguaje'],
  ['React', 'Frontend'], ['Next.js', 'Frontend'], ['Vue', 'Frontend'], ['Tailwind CSS', 'Frontend'], ['UI/UX', 'Diseño'],
  ['Node.js', 'Backend'], ['Express', 'Backend'], ['FastAPI', 'Backend'], ['Django', 'Backend'], ['Spring Boot', 'Backend'],
  ['Flutter', 'Móvil'], ['React Native', 'Móvil'],
  ['PostgreSQL', 'Datos'], ['MongoDB', 'Datos'], ['Neo4j', 'Datos'], ['Redis', 'Datos'],
  ['Docker', 'DevOps'], ['AWS', 'DevOps'], ['Linux', 'DevOps'],
  ['Stripe', 'Integraciones'], ['IA / LLMs', 'Integraciones'], ['WordPress', 'CMS'], ['Shopify', 'CMS'],
];

const RELATED = [
  ['JavaScript', 'TypeScript'], ['JavaScript', 'React'], ['JavaScript', 'Vue'], ['JavaScript', 'Node.js'],
  ['TypeScript', 'Next.js'], ['React', 'Next.js'], ['React', 'React Native'], ['React', 'Tailwind CSS'],
  ['Node.js', 'Express'], ['Python', 'FastAPI'], ['Python', 'Django'], ['Python', 'IA / LLMs'], ['Java', 'Spring Boot'],
  ['Dart', 'Flutter'], ['Flutter', 'React Native'], ['PostgreSQL', 'MongoDB'], ['MongoDB', 'Redis'], ['Neo4j', 'MongoDB'],
  ['Docker', 'Linux'], ['Docker', 'AWS'], ['Express', 'Stripe'], ['Shopify', 'Stripe'], ['WordPress', 'Shopify'],
  ['UI/UX', 'Tailwind CSS'], ['FastAPI', 'Docker'], ['Next.js', 'Stripe'], ['Redis', 'Node.js'],
];

const USERS = [
  { key: 'admin', id: '10000000-0000-4000-8000-000000000001', name: 'Angel Dzul', email: 'admin@devbridge.mx', role: 'ADMIN', company: 'DevBridge Studios' },
  { key: 'c1', id: '10000000-0000-4000-8000-000000000002', name: 'Mariana López', email: 'mariana@cafeteriaelparque.mx', role: 'CLIENT', company: 'Cafetería El Parque' },
  { key: 'c2', id: '10000000-0000-4000-8000-000000000003', name: 'Roberto Canul', email: 'roberto@logisticamaya.mx', role: 'CLIENT', company: 'Logística Maya' },
  { key: 'c3', id: '10000000-0000-4000-8000-000000000004', name: 'Fernanda Pech', email: 'fernanda@clinicadentalsonrie.mx', role: 'CLIENT', company: 'Clínica Dental Sonríe' },
  { key: 'c4', id: '10000000-0000-4000-8000-000000000005', name: 'Jorge Herrera', email: 'jorge@inmobiliariayuc.mx', role: 'CLIENT', company: 'Inmobiliaria Yucatán' },
  { key: 'd1', id: '10000000-0000-4000-8000-000000000006', name: 'Luis Chan', email: 'luis@devbridge.mx', role: 'DEVELOPER', bio: 'Full stack JS', rating: 4.9,
    skills: [['JavaScript', 5], ['TypeScript', 4], ['React', 5], ['Next.js', 4], ['Node.js', 4], ['Tailwind CSS', 4], ['Stripe', 3]] },
  { key: 'd2', id: '10000000-0000-4000-8000-000000000007', name: 'Sofía Euán', email: 'sofia@devbridge.mx', role: 'DEVELOPER', bio: 'Backend y datos', rating: 4.8,
    skills: [['Python', 5], ['FastAPI', 5], ['Django', 4], ['PostgreSQL', 5], ['Docker', 4], ['IA / LLMs', 4], ['Neo4j', 3]] },
  { key: 'd3', id: '10000000-0000-4000-8000-000000000008', name: 'Diego May', email: 'diego@devbridge.mx', role: 'DEVELOPER', bio: 'Apps móviles', rating: 4.6,
    skills: [['Dart', 5], ['Flutter', 5], ['React Native', 3], ['JavaScript', 3], ['UI/UX', 4]] },
  { key: 'd4', id: '10000000-0000-4000-8000-000000000009', name: 'Valeria Ku', email: 'valeria@devbridge.mx', role: 'DEVELOPER', bio: 'E-commerce y CMS', rating: 4.7,
    skills: [['Shopify', 5], ['WordPress', 5], ['Stripe', 4], ['JavaScript', 3], ['UI/UX', 4], ['Tailwind CSS', 3]] },
  { key: 'd5', id: '10000000-0000-4000-8000-000000000010', name: 'Andrés Poot', email: 'andres@devbridge.mx', role: 'DEVELOPER', bio: 'Java empresarial y nube', rating: 4.5,
    skills: [['Java', 5], ['Spring Boot', 5], ['PostgreSQL', 4], ['AWS', 4], ['Docker', 4], ['Linux', 5]] },
  { key: 'd6', id: '10000000-0000-4000-8000-000000000011', name: 'Camila Uc', email: 'camila@devbridge.mx', role: 'DEVELOPER', bio: 'Frontend y diseño', rating: 4.4,
    skills: [['React', 4], ['Vue', 4], ['JavaScript', 4], ['UI/UX', 5], ['Tailwind CSS', 5], ['Node.js', 2]] },
  { key: 'test', id: '10000000-0000-4000-8000-000000000012', name: 'Usuario de Prueba', email: 'prueba@devbridge.mx', role: 'CLIENT', roles: ['CLIENT', 'DEVELOPER', 'ADMIN'],
    company: 'Empresa de Prueba', bio: 'Cuenta de prueba con modo cliente, programador y administrador', rating: 5.0,
    skills: [['JavaScript', 4], ['React', 4], ['Node.js', 3]] },
];

const PROJECTS = [
  { key: 'p1', id: '20000000-0000-4000-8000-000000000001', client: 'c1', title: 'Sistema de pedidos en línea para cafetería', category: 'web', budget: 38000, deadline: '2026-12-15',
    description: 'Menú digital con pedidos para recoger, pagos con tarjeta y panel para la cocina.',
    skills: [['React', 3], ['Node.js', 3], ['Stripe', 2]], phase: 'ENTREGADO', dev: 'd1', commission: 0.25, paid: true },
  { key: 'p2', id: '20000000-0000-4000-8000-000000000002', client: 'c2', title: 'Rastreo de flotilla en tiempo real', category: 'sistema', budget: 95000, deadline: '2027-01-30',
    description: 'Mapa con la ubicación de los camiones, rutas optimizadas y alertas de retraso para los clientes.',
    skills: [['Python', 4], ['FastAPI', 3], ['PostgreSQL', 3], ['Docker', 2]], phase: 'DESARROLLO', dev: 'd2', commission: 0.22 },
  { key: 'p3', id: '20000000-0000-4000-8000-000000000003', client: 'c3', title: 'App de citas para clínica dental', category: 'movil', budget: 52000, deadline: '2027-01-10',
    description: 'App para agendar citas, recordatorios automáticos y expediente básico del paciente.',
    skills: [['Flutter', 4], ['Dart', 3], ['UI/UX', 2]], phase: 'QA', dev: 'd3', commission: 0.25 },
  { key: 'p4', id: '20000000-0000-4000-8000-000000000004', client: 'c4', title: 'Portal inmobiliario con buscador', category: 'web', budget: 60000, deadline: '2027-02-20',
    description: 'Catálogo de propiedades con filtros, mapa, galería y formulario de contacto para asesores.',
    skills: [['Next.js', 3], ['React', 3], ['Tailwind CSS', 2], ['PostgreSQL', 2]], phase: 'PUBLICADO', commission: 0.25 },
  { key: 'p5', id: '20000000-0000-4000-8000-000000000005', client: 'c1', title: 'Tienda en línea de café de especialidad', category: 'ecommerce', budget: 45000, deadline: '2027-01-25',
    description: 'Tienda con suscripción mensual de café, pasarela de pago y envíos a toda la península.',
    skills: [['Shopify', 3], ['Stripe', 3], ['UI/UX', 2]], phase: 'PUBLICADO', commission: 0.2 },
  { key: 'p6', id: '20000000-0000-4000-8000-000000000006', client: 'c2', title: 'Chatbot de atención a clientes con IA', category: 'automatizacion', budget: 30000, deadline: '2027-01-15',
    description: 'Asistente que responde el estado de los envíos por WhatsApp usando la base de datos de guías.',
    skills: [['Python', 3], ['IA / LLMs', 3], ['FastAPI', 2]], phase: 'PUBLICADO', commission: 0.3 },
  { key: 'p7', id: '20000000-0000-4000-8000-000000000007', client: 'c3', title: 'Sistema de inventario de insumos', category: 'sistema', budget: 70000, deadline: '2027-03-01',
    description: 'Control de material dental por sucursal con alertas de stock mínimo y reportes mensuales.',
    skills: [['Java', 3], ['Spring Boot', 3], ['PostgreSQL', 3], ['AWS', 2]], phase: 'ENTREGADO', dev: 'd5', commission: 0.25, paid: false },
  { key: 'p8', id: '20000000-0000-4000-8000-000000000008', client: 'c4', title: 'Recorridos virtuales 360°', category: 'web', budget: 28000, deadline: '2027-02-10',
    description: 'Visor de recorridos 360° integrado al portal de la inmobiliaria.',
    skills: [['JavaScript', 3], ['React', 2]], phase: 'SOLICITUD' },
  { key: 'p9', id: '20000000-0000-4000-8000-000000000009', client: 'c1', title: 'Programa de lealtad con app móvil', category: 'movil', budget: 48000, deadline: '2027-03-15',
    description: 'Tarjeta de puntos digital, cupones y notificaciones para clientes frecuentes.',
    skills: [['React Native', 3], ['Node.js', 2], ['Redis', 2]], phase: 'SOLICITUD' },
  { key: 'p10', id: '20000000-0000-4000-8000-000000000010', client: 'c2', title: 'Panel de analítica de entregas', category: 'sistema', budget: 40000, deadline: '2027-02-05',
    description: 'Dashboard con indicadores de entregas a tiempo, costos por ruta y exportación a Excel.',
    skills: [['Vue', 3], ['Node.js', 2], ['PostgreSQL', 2]], phase: 'PUBLICADO', commission: 0.25 },
];

const PATH = {
  SOLICITUD: ['SOLICITUD'],
  PUBLICADO: ['SOLICITUD', 'PUBLICADO'],
  DESARROLLO: ['SOLICITUD', 'PUBLICADO', 'DESARROLLO'],
  QA: ['SOLICITUD', 'PUBLICADO', 'DESARROLLO', 'QA'],
  ENTREGADO: ['SOLICITUD', 'PUBLICADO', 'DESARROLLO', 'QA', 'ENTREGADO'],
};

const TICKETS = [
  { project: 'p1', title: 'El botón de pagar no responde en iPhone', severity: 'ALTA', status: 'RESUELTO', phase: 'QA' },
  { project: 'p3', title: 'Los recordatorios llegan con una hora de diferencia', severity: 'MEDIA', status: 'ABIERTO', phase: 'QA' },
  { project: 'p3', title: 'Cambiar el color del botón principal', severity: 'BAJA', status: 'EN_PROCESO', phase: 'QA' },
  { project: 'p2', title: 'Agregar filtro por chofer en el mapa', severity: 'MEDIA', status: 'ABIERTO', phase: 'DESARROLLO' },
  { project: 'p7', title: 'Reporte mensual no incluye la sucursal norte', severity: 'ALTA', status: 'RESUELTO', phase: 'ENTREGADO' },
];

async function syncPostgres(ids, pids) {
  const pgConn = env.pgAdminUrl || env.pgUrl;
  if (!pgConn) {
    console.log('7/7 PostgreSQL omitido (PG_ADMIN_URL / PG_URL no configurada).');
    return;
  }

  console.log('7/7 Sincronizando usuarios, proyectos_fin, pagos y billeteras en PostgreSQL...');
  const pool = createPool(pgConn);
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // 1. Usuarios espejo
      for (const u of USERS) {
        await client.query(
          `INSERT INTO devbridge.usuarios (id, email, nombre, rol, creado_en)
           VALUES ($1, LOWER($2), $3, $4::devbridge.rol_usuario, now() - interval '60 days')
           ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, nombre = EXCLUDED.nombre, rol = EXCLUDED.rol`,
          [ids[u.key], u.email, u.name, u.role],
        );
        if (u.role === 'DEVELOPER' || (u.roles && u.roles.includes('DEVELOPER'))) {
          await client.query(
            `INSERT INTO devbridge.billeteras (desarrollador_id, saldo)
             VALUES ($1, 0.00)
             ON CONFLICT (desarrollador_id) DO NOTHING`,
            [ids[u.key]],
          );
        }
      }

      // 2. Proyectos aprobados (con comisión)
      for (const p of PROJECTS) {
        if (!p.commission) continue;
        const netPay = Number((p.budget * (1 - p.commission)).toFixed(2));
        await client.query(
          `INSERT INTO devbridge.proyectos_fin (
             proyecto_id, cliente_id, desarrollador_id, titulo, presupuesto, comision_pct, pago_neto, estado_pago
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::devbridge.estado_pago)
           ON CONFLICT (proyecto_id) DO UPDATE
             SET desarrollador_id = EXCLUDED.desarrollador_id,
                 titulo = EXCLUDED.titulo,
                 presupuesto = EXCLUDED.presupuesto,
                 comision_pct = EXCLUDED.comision_pct,
                 pago_neto = EXCLUDED.pago_neto,
                 estado_pago = EXCLUDED.estado_pago,
                 actualizado_en = now()`,
          [
            pids[p.key],
            ids[p.client],
            p.dev ? ids[p.dev] : null,
            p.title,
            p.budget,
            p.commission,
            netPay,
            p.paid ? 'PAGADO' : 'PENDIENTE',
          ],
        );
      }

      // 3. Pago confirmado de p1 y liquidación idempotente hacia la billetera de Luis Chan
      await client.query(
        `INSERT INTO devbridge.pagos (
           id, proyecto_id, cliente_id, proveedor, session_id, monto, moneda, estado, creado_en, pagado_en
         )
         VALUES (
           '30000000-0000-4000-8000-000000000001', $1, $2, 'demo', 'demo_seed_p1', 38000.00, 'MXN', 'PAGADO',
           now() - interval '4 days', now() - interval '4 days'
         )
         ON CONFLICT (session_id) DO NOTHING`,
        [pids.p1, ids.c1],
      );

      await client.query('SELECT * FROM devbridge.fn_liquidar_proyecto($1)', [pids.p1]);

      // 4. Retiro de ejemplo en estado SOLICITADO
      await client.query(
        `INSERT INTO devbridge.retiros (id, desarrollador_id, monto, estado, nota, solicitado_en)
         VALUES (
           '40000000-0000-4000-8000-000000000001', $1, 8500.00, 'SOLICITADO',
           'Transferencia a cuenta CLABE terminación 4821', now() - interval '1 day'
         )
         ON CONFLICT (id) DO NOTHING`,
        [ids.d1],
      );

      await client.query('COMMIT');
      console.log('PostgreSQL sincronizado correctamente.');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

async function main() {
  if (process.env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    throw new Error('El seed BORRA los datos de la app. En producción usa "npm run create-admin"; si de verdad quieres datos demo agrega --force.');
  }
  console.log('1/7 Verificando restricciones e índices en Neo4j...');
  for (const stmt of SCHEMA) {
    try {
      await write(stmt);
    } catch (e) {
      // Si se ejecuta con el usuario devbridge_app sin permisos DDL, las constraints ya vienen de db:setup
      if (!/permission|unauthorized|forbidden/i.test(e.message)) throw e;
    }
  }

  console.log('2/7 Borrando datos anteriores de la app en Neo4j...');
  await write('MATCH (n) WHERE n:User OR n:Project OR n:Skill OR n:Phase OR n:Ticket OR n:Deliverable OR n:Session OR n:Notification OR n:Message OR n:Payment OR n:PasswordReset OR n:AuditEvent DETACH DELETE n');

  console.log('3/7 Fases y flujo de trabajo...');
  await write('UNWIND $phases AS ph CREATE (:Phase {key: ph.key, name: ph.name, order: ph.order})', { phases: PHASES });
  for (const [from, type, to] of TRANSITIONS) {
    await write(`MATCH (a:Phase {key: $from}), (b:Phase {key: $to}) CREATE (a)-[:${type}]->(b)`, { from, to });
  }

  console.log('4/7 Habilidades y afinidades...');
  await write('UNWIND $skills AS s CREATE (:Skill {name: s[0], category: s[1]})', { skills: SKILLS });
  await write('UNWIND $pairs AS p MATCH (a:Skill {name: p[0]}), (b:Skill {name: p[1]}) CREATE (a)-[:RELATED_TO]->(b)', { pairs: RELATED });

  console.log('5/7 Usuarios...');
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const ids = {};
  for (const u of USERS) {
    const roles = u.roles ?? [u.role];
    const [row] = await write(`
      CREATE (u:User {id: $id, name: $name, email: $email, passwordHash: $hash, role: $role, roles: $roles,
                      status: 'APPROVED', company: $company, bio: $bio, createdAt: datetime() - duration({days: 60})})
      FOREACH (_ IN CASE WHEN 'CLIENT' IN $roles THEN [1] ELSE [] END | SET u:Client)
      FOREACH (_ IN CASE WHEN 'DEVELOPER' IN $roles THEN [1] ELSE [] END | SET u:Developer, u.rating = coalesce($rating, 5.0), u.available = true)
      FOREACH (_ IN CASE WHEN 'ADMIN' IN $roles THEN [1] ELSE [] END | SET u:Admin)
      WITH u
      UNWIND (CASE WHEN size($skills) = 0 THEN [null] ELSE $skills END) AS sk
      OPTIONAL MATCH (s:Skill {name: sk[0]})
      FOREACH (_ IN CASE WHEN s IS NULL THEN [] ELSE [1] END | CREATE (u)-[:HAS_SKILL {level: sk[1]}]->(s))
      RETURN DISTINCT u.id AS id`,
    { id: u.id, name: u.name, email: u.email, hash: passwordHash, role: u.role, roles, company: u.company ?? null, bio: u.bio ?? null, rating: u.rating ?? null, skills: u.skills ?? [] });
    ids[u.key] = row.id;
  }

  console.log('6/7 Proyectos, historial, tickets y entregables...');
  const pids = {};
  for (const [i, p] of PROJECTS.entries()) {
    const path = PATH[p.phase];
    const start = 40 - i * 3;
    const [row] = await write(`
      MATCH (c:Client {id: $clientId})
      CREATE (p:Project {id: $id, title: $title, description: $description, category: $category,
        budget: toFloat($budget), deadline: date($deadline), paid: $paid, version: 1,
        createdAt: datetime() - duration({days: $start}), updatedAt: datetime() - duration({days: $start - size($path)})})
      SET p.commissionRate = $commission,
          p.netPay = CASE WHEN $commission IS NULL THEN null ELSE round($budget * (1 - $commission), 2) END,
          p.paidAt = CASE WHEN $paid THEN datetime() - duration({days: 4}) ELSE null END
      CREATE (c)-[:REQUESTED {at: p.createdAt}]->(p)
      WITH p
      UNWIND range(0, size($path) - 1) AS idx
      MATCH (ph:Phase {key: $path[idx]})
      CREATE (p)-[:PASSED_THROUGH {at: p.createdAt + duration({days: idx * 2}), by: $clientId, note: 'Datos iniciales'}]->(ph)
      WITH p, idx, ph WHERE idx = size($path) - 1
      CREATE (p)-[:IN_PHASE {since: p.createdAt + duration({days: idx * 2})}]->(ph)
      RETURN p.id AS id`,
    { id: p.id, clientId: ids[p.client], title: p.title, description: p.description, category: p.category, budget: p.budget,
      deadline: p.deadline, paid: !!p.paid, start, path, commission: p.commission ?? null });
    pids[p.key] = row.id;

    await write('MATCH (p:Project {id: $id}) UNWIND $skills AS s MATCH (k:Skill {name: s[0]}) CREATE (p)-[:REQUIRES {minLevel: s[1]}]->(k)',
      { id: row.id, skills: p.skills });
    if (p.commission) {
      await write('MATCH (a:Admin {id: $a}), (p:Project {id: $p}) CREATE (a)-[:APPROVED {at: p.createdAt + duration({days: 2}), commissionRate: p.commissionRate}]->(p)',
        { a: ids.admin, p: row.id });
    }
    if (p.dev) {
      await write('MATCH (d:Developer {id: $d}), (p:Project {id: $p}) CREATE (d)-[:CLAIMED {at: p.createdAt + duration({days: 4}), assignedBy: $d}]->(p)',
        { d: ids[p.dev], p: row.id });
    }
    if (['QA', 'ENTREGADO'].includes(p.phase)) {
      await write(`MATCH (d:Developer {id: $d}), (p:Project {id: $p})
        CREATE (d)-[:SUBMITTED]->(:Deliverable {id: randomUUID(), url: $url, notes: 'Versión lista para revisión',
          status: $status, createdAt: p.createdAt + duration({days: 6})})-[:FOR]->(p)`,
      { d: ids[p.dev], p: row.id, url: `https://github.com/devbridge-demo/${p.key}`, status: p.phase === 'ENTREGADO' ? 'APROBADO' : 'PENDIENTE' });
    }
  }

  for (const t of TICKETS) {
    await write(`
      MATCH (c:Client)-[:REQUESTED]->(p:Project {id: $p}), (ph:Phase {key: $phase})
      CREATE (t:Ticket {id: randomUUID(), title: $title, description: $title, severity: $severity, status: $status,
                        createdAt: datetime() - duration({days: 3}), updatedAt: datetime()})
      CREATE (c)-[:OPENED]->(t)-[:ABOUT]->(p)
      CREATE (t)-[:RAISED_IN]->(ph)`,
    { p: pids[t.project], ...t });
  }

  // Calificación del proyecto entregado y conversación de ejemplo (pagos ahora viven en PostgreSQL)
  await write(`MATCH (c:Client {id: $c})-[:REQUESTED]->(p:Project {id: $p})<-[:CLAIMED]-(d:Developer)
    CREATE (c)-[:RATED {score: 5, comment: 'Excelente trabajo y muy buena comunicación', at: datetime() - duration({days: 5}), projectId: p.id}]->(d)
    SET d.ratingCount = 1`, { c: ids.c1, p: pids.p1 });

  const chat = [
    ['c2', 'Hola, ¿podemos agregar el filtro por chofer antes de la entrega?'],
    ['d2', 'Claro, lo incluyo en esta iteración.'],
    ['admin', 'Perfecto, queda registrado en el ticket.'],
  ];
  for (const [i, [who, text]] of chat.entries()) {
    await write(`MATCH (u:User {id: $u}), (p:Project {id: $p})
      CREATE (u)-[:WROTE]->(:Message {id: randomUUID(), text: $text, createdAt: datetime() - duration({hours: $h})})-[:IN]->(p)`,
    { u: ids[who], p: pids.p2, text, h: 10 - i * 3 });
  }

  await syncPostgres(ids, pids);

  const [counts] = await read(`
    MATCH (n) WHERE n:User OR n:Project OR n:Skill OR n:Phase OR n:Ticket OR n:Deliverable OR n:Session OR n:Notification OR n:Message OR n:PasswordReset
    WITH count(n) AS nodes
    MATCH (a)-[r]->(b) WHERE (a:User OR a:Project OR a:Skill OR a:Phase OR a:Ticket OR a:Deliverable OR a:Message)
    RETURN nodes, count(r) AS relationships`);
  console.log(`\nListo: ${counts.nodes} nodos y ${counts.relationships} relaciones en Neo4j.`);
  console.log(`Cuentas de demo (contraseña para todas: ${DEMO_PASSWORD})`);
  for (const u of USERS) console.log(`  ${u.role.padEnd(9)} ${u.email}`);
}

main()
  .catch((e) => { console.error('Error en el seed:', e.message); process.exitCode = 1; })
  .finally(() => driver.close());
