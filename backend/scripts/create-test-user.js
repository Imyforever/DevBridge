// Crea o actualiza (idempotente) el usuario de prueba con roles de Cliente, Programador y Administrador.
// Solo para desarrollo: se niega a correr en producción (sería un admin con contraseña conocida).
// Uso: npm run create-test-user   (desde /backend)
import bcrypt from 'bcryptjs';
import { driver, write } from '../src/config/neo4j.js';
import { closePg, pool as pgPool, query as pgQuery } from '../src/config/postgres.js';
import { SCHEMA } from './schema.js';
import { env } from '../src/config/env.js';

if (env.isProd) {
  console.error('create-test-user está deshabilitado en producción.');
  process.exit(1);
}

// Misma contraseña de demostración (DEMO_PASSWORD) definida en scripts/seed.js
export const DEMO_PASSWORD = 'Demo123!';

const TEST_USER = {
  name: 'Usuario de Prueba',
  email: 'prueba@devbridge.mx',
  role: 'CLIENT',
  roles: ['CLIENT', 'DEVELOPER', 'ADMIN'],
  company: 'Empresa de Prueba',
  bio: 'Cuenta de prueba con modo cliente, programador y administrador',
  rating: 5.0,
  skills: [
    ['JavaScript', 4, 'Lenguaje'],
    ['React', 4, 'Frontend'],
    ['Node.js', 3, 'Backend'],
  ],
};

try {
  for (const stmt of SCHEMA) {
    try {
      await write(stmt);
    } catch (e) {
      if (!/permission|unauthorized|forbidden/i.test(e.message)) throw e;
    }
  }
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const [row] = await write(`
    MERGE (u:User {email: toLower($email)})
    ON CREATE SET u.id = randomUUID(), u.createdAt = datetime()
    SET u:Client:Developer:Admin,
        u.name = $name,
        u.role = $role,
        u.roles = $roles,
        u.status = 'APPROVED',
        u.company = coalesce(u.company, $company),
        u.bio = coalesce(u.bio, $bio),
        u.rating = coalesce(u.rating, $rating),
        u.available = true,
        u.passwordHash = $hash,
        u.failedLogins = 0,
        u.lockedUntil = null
    WITH u
    UNWIND $skills AS sk
    MERGE (s:Skill {name: sk[0]})
    ON CREATE SET s.category = sk[2]
    MERGE (u)-[h:HAS_SKILL]->(s)
    SET h.level = sk[1]
    RETURN DISTINCT u.id AS id, u.email AS email, u.roles AS roles`,
  { ...TEST_USER, hash });
  if (pgPool && row?.id) {
    await pgQuery(
      `INSERT INTO devbridge.usuarios (id, email, nombre, rol)
       VALUES ($1, LOWER($2), $3, 'CLIENT')
       ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, nombre = EXCLUDED.nombre`,
      [row.id, row.email, TEST_USER.name],
    );
    await pgQuery(
      `INSERT INTO devbridge.billeteras (desarrollador_id, saldo) VALUES ($1, 0.00) ON CONFLICT (desarrollador_id) DO NOTHING`,
      [row.id],
    );
  }
  console.log(`Usuario de prueba listo: ${row.email} (roles: ${row.roles.join(', ')}, contraseña: ${DEMO_PASSWORD})`);
} catch (e) {
  console.error('Error creando usuario de prueba:', e.message);
  process.exitCode = 1;
} finally {
  await Promise.allSettled([driver.close(), closePg()]);
}
