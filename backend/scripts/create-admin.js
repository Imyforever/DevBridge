// Crea (o actualiza) la cuenta de administrador real para producción (en Neo4j y PostgreSQL).
// Uso: ADMIN_NAME="Tu Nombre" ADMIN_EMAIL=tu@correo.com ADMIN_PASSWORD='...' npm run create-admin
import bcrypt from 'bcryptjs';
import { driver, write } from '../src/config/neo4j.js';
import { closePg, pool as pgPool, query as pgQuery } from '../src/config/postgres.js';
import { password } from '../src/controllers/schemas.js';
import { SCHEMA, PHASES, TRANSITIONS } from './schema.js';

const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
try {
  if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Define ADMIN_NAME, ADMIN_EMAIL y ADMIN_PASSWORD');
  const check = password.safeParse(ADMIN_PASSWORD);
  if (!check.success) throw new Error(`Contraseña débil: ${check.error.issues.map((i) => i.message).join(', ')}`);
  for (const stmt of SCHEMA) {
    try {
      await write(stmt);
    } catch (e) {
      if (!/permission|unauthorized|forbidden/i.test(e.message)) throw e;
    }
  }
  await write('UNWIND $phases AS ph MERGE (p:Phase {key: ph.key}) SET p.name = ph.name, p.order = ph.order', { phases: PHASES });
  for (const [from, type, to] of TRANSITIONS) await write(`MATCH (a:Phase {key: $from}), (b:Phase {key: $to}) MERGE (a)-[:${type}]->(b)`, { from, to });
  const hash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  const [row] = await write(`MERGE (u:User {email: toLower($email)})
    ON CREATE SET u.id = randomUUID(), u.createdAt = datetime()
    SET u:Admin, u.name = $name, u.role = 'ADMIN', u.roles = ['ADMIN'], u.status = 'APPROVED', u.passwordHash = $hash, u.failedLogins = 0, u.lockedUntil = null
    RETURN u.id AS id, u.email AS email`,
  { email: ADMIN_EMAIL, name: ADMIN_NAME, hash });

  if (pgPool && row?.id) {
    await pgQuery(
      `INSERT INTO devbridge.usuarios (id, email, nombre, rol)
       VALUES ($1, LOWER($2), $3, 'ADMIN')
       ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, nombre = EXCLUDED.nombre, rol = 'ADMIN'`,
      [row.id, row.email, ADMIN_NAME],
    );
  }
  console.log(`Administrador listo: ${ADMIN_EMAIL}`);
} catch (e) {
  console.error('Error:', e.message);
  process.exitCode = 1;
} finally {
  await Promise.allSettled([driver.close(), closePg()]);
}
