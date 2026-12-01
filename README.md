# DevBridge Studios

Plataforma web para una agencia de software tipo drop-servicing. Los clientes envían solicitudes de proyectos, la agencia las aprueba y fija su comisión, los desarrolladores aprobados reclaman el proyecto, entregan su trabajo y la agencia revisa la calidad antes de entregarlo al cliente. Al completarse entrega y pago, el pago neto se liquida automáticamente en la billetera del desarrollador.

Proyecto de Bases de Datos Avanzadas (Universidad Anáhuac Mayab). Opera con **dos motores de bases de datos** complementarios:
- **PostgreSQL (Neon remoto)**: finanzas, pagos, billeteras, movimientos contables append-only, retiros, auditoría y bitácora de respaldos.
- **Neo4j 5 Enterprise (Docker con licencia `eval` y RBAC)**: usuarios, habilidades, proyectos, máquina de estados (`:Phase`), matchmaking, recomendaciones, chat y tickets.

Documentación relacionada:
- Funcionamiento, arquitectura dual, transacciones, concurrencia y respaldos: [docs/FUNCIONAMIENTO.md](docs/FUNCIONAMIENTO.md)
- Capas del backend y principios SOLID: [docs/ARQUITECTURA_SOLID.md](docs/ARQUITECTURA_SOLID.md)
- Seguridad y formato de errores: [docs/SEGURIDAD.md](docs/SEGURIDAD.md)
- Conexión remota y TLS: [deploy/README.md](deploy/README.md)

## Entregables de la rúbrica → archivo

| Criterio de la rúbrica | Archivos / Implementación | Cómo verificar |
|---|---|---|
| **Base relacional (PostgreSQL)**: esquema, diccionario de datos, índices, vistas, triggers append-only y funciones PL/pgSQL | [database/postgres/01_esquema.sql](database/postgres/01_esquema.sql), [database/postgres/03_datos.sql](database/postgres/03_datos.sql) | `npm run db:setup` / `psql "$PG_ADMIN_URL" -v ON_ERROR_STOP=1 -f database/postgres/01_esquema.sql` |
| **Base no relacional (Neo4j 5 Enterprise)**: restricciones, índices, máquina de fases (`:Phase`) y datos sincronizados | [database/neo4j/01_esquema.cypher](database/neo4j/01_esquema.cypher), [docker-compose.yml](docker-compose.yml), [backend/scripts/seed.js](backend/scripts/seed.js) | `docker compose --env-file backend/.env up -d && npm run db:setup && npm run seed` |
| **Usuarios, roles y privilegios** (PostgreSQL + RLS + GRANT por columna; Neo4j Enterprise RBAC) | [database/postgres/02_seguridad.sql](database/postgres/02_seguridad.sql), [database/neo4j/02_seguridad.cypher](database/neo4j/02_seguridad.cypher) | `npm run db:setup` (crea roles `devbridge_owner`, `devbridge_app`, `devbridge_analista`, `devbridge_respaldo` y RBAC `app_backend`, `analista`, `respaldo`) |
| **Software de respaldo y recuperación** (pg_dump/pg_restore + réplica Neon; exportación Cypher gzip + AuraDB + cron + SHA-256) | [backend/src/services/backupService.js](backend/src/services/backupService.js), [backend/scripts/backup.js](backend/scripts/backup.js), [backend/scripts/restore.js](backend/scripts/restore.js), [frontend/src/features/admin/components/AdminBackupsTab.jsx](frontend/src/features/admin/components/AdminBackupsTab.jsx) | `npm run backup` / `npm run restore -- --motor postgres\|neo4j --archivo <ruta> --si` / Panel Admin → Respaldos |
| **Aplicación completa (consultas y actualizaciones en ambas bases desde la UI)** | API: [backend/src/routes/index.js](backend/src/routes/index.js), [backend/src/sql/](backend/src/sql/finance.js), [backend/src/cypher/](backend/src/cypher/projects.js). UI: [frontend/src/features/admin/components/AdminFinanceTab.jsx](frontend/src/features/admin/components/AdminFinanceTab.jsx) (retiros + reembolsos PG), [DevWalletTab.jsx](frontend/src/features/developer/components/DevWalletTab.jsx) (billetera PG), [AdminGraphTab.jsx](frontend/src/features/admin/components/AdminGraphTab.jsx) / [AdminProjectsTab.jsx](frontend/src/features/admin/components/AdminProjectsTab.jsx) (Neo4j) | `npm run dev` → Cliente, Programador y Administrador en `http://localhost:5173` |
| **Transacciones y control de concurrencia** (`tx` con reintento `40001`/`40P01`, `writeTx`, `dualTx`, `FOR UPDATE`, bloqueo optimista `version`) | [backend/src/config/postgres.js](backend/src/config/postgres.js), [backend/src/config/neo4j.js](backend/src/config/neo4j.js), [backend/src/config/dualTx.js](backend/src/config/dualTx.js), [backend/scripts/demo-concurrencia.js](backend/scripts/demo-concurrencia.js), [docs/FUNCIONAMIENTO.md](docs/FUNCIONAMIENTO.md) | `npm run demo:concurrencia` y `npm run verify` |
| **Buenas prácticas de seguridad y conexión remota** (TLS Neon, Bolt remoto/túnel, JWT+cookie httpOnly, CSRF, Zod `.strict()`, enlaces opacos `ref`, PDFs, sin secretos) | [deploy/README.md](deploy/README.md), [docs/SEGURIDAD.md](docs/SEGURIDAD.md), [backend/.env.example](backend/.env.example), [frontend/src/features/admin/components/AdminConnectionsTab.jsx](frontend/src/features/admin/components/AdminConnectionsTab.jsx) | `npm run check` / `GET /api/admin/db-status` / Panel Admin → Conexiones |
| **Pruebas unitarias y verificación** (sin BD, repositorios en memoria + compilación frontend) | [backend/tests/dual-db.test.js](backend/tests/dual-db.test.js), [backend/tests/unit.test.js](backend/tests/unit.test.js) | `npm run verify` |

## Estructura del proyecto

- `database/postgres/`: scripts entregables independientes (`01_esquema.sql`, `02_seguridad.sql`, `03_datos.sql`) con esquema `devbridge`, funciones PL/pgSQL `FOR UPDATE`, triggers append-only, vistas, roles de mínimo privilegio y RLS.
- `database/neo4j/`: scripts entregables (`01_esquema.cypher`, `02_seguridad.cypher`) con restricciones, índices, máquina de fases y RBAC de Neo4j 5 Enterprise (`app_backend`, `analista`, `respaldo`).
- `docker-compose.yml`: contenedor `neo4j:5-enterprise` (APOC, puertos 7474/7687 en `0.0.0.0`, volumen `./backups/neo4j:/backups`, TLS opcional).
- `backend/src/`: API Express 5 (ESM) por capas (`routes/`, `controllers/`, `services/`, `repositories/`, `cypher/`, `sql/`, `policies/`, `adapters/`, `config/`).
- `backend/scripts/`: `db-setup.js`, `seed.js`, `check.js`, `backup.js`, `restore.js`, `demo-concurrencia.js`, `create-admin.js`.
- `frontend/`: aplicación React 19 + Vite 7.

## Requisitos

- Node.js 20 o superior.
- Docker y Docker Compose (para Neo4j 5 Enterprise).
- Instancia PostgreSQL (recomendado [Neon](https://neon.tech) con `sslmode=require`).
- Opcional para respaldos de PostgreSQL: herramientas cliente `pg_dump` y `pg_restore` en el `PATH`.

## Instalación paso a paso (Docker + Neon)

1. **Instalar dependencias:**
   ```bash
   npm install
   ```

2. **Configurar variables de entorno:**
   Copia `backend/.env.example` a `backend/.env` y llena tus credenciales de Neon (`PG_URL`, `PG_ADMIN_URL`), Neo4j (`NEO4J_URI`, `NEO4J_ADMIN_PASSWORD`, `NEO4J_PASSWORD`) y `JWT_SECRET` (mínimo 32 caracteres). Las variables de respaldo (`PG_BACKUP_URL`, `PG_REPLICA_URL`, `AURA_*`, `BACKUP_CRON`) son opcionales: la app arranca aunque falten.

3. **Levantar Neo4j 5 Enterprise en Docker:**
   ```bash
   docker compose --env-file backend/.env up -d
   ```

4. **Aplicar esquemas, roles y seguridad en ambas bases (idempotente):**
   ```bash
   npm run db:setup
   ```
   También puedes ejecutar los scripts entregables manualmente con `psql` y `cypher-shell` (ver encabezados de `database/postgres/*.sql` y `database/neo4j/*.cypher`).

5. **Cargar datos de demostración sincronizados en Neo4j y PostgreSQL:**
   ```bash
   npm run seed
   ```

6. **Verificar conexiones y arrancar la plataforma:**
   ```bash
   npm run check
   npm run dev
   ```
   Abre `http://localhost:5173` (API en `http://localhost:4000`).

## Scripts operativos

```bash
# Aplicar esquemas, seguridad RBAC/RLS y datos base en PostgreSQL y Neo4j
npm run db:setup

# Cargar datos demo coherentes en ambas bases (mismos UUID)
npm run seed

# Verificar conectividad y consultas en Neo4j + PostgreSQL
npm run check

# Ejecutar respaldo completo (pg_dump -Fc + réplica PG opcional + Neo4j .cypher.gz + AuraDB opcional)
npm run backup

# Restaurar un respaldo (exige confirmación explícita --si)
npm run restore -- --motor postgres --archivo backups/postgres/devbridge-AAAAMMDD-HHMM.dump --si
npm run restore -- --motor neo4j --archivo backups/neo4j/devbridge-AAAAMMDD-HHMM.cypher.gz --si

# Demostración de concurrencia (5 reclamos, 5 retiros > saldo, 2 updates misma versión)
npm run demo:concurrencia

# Pruebas unitarias en memoria + build del frontend
npm run verify
```

## Conexión remota

- **PostgreSQL (Neon)**: conexión cifrada por TLS (`sslmode=require`) usando el rol restringido `devbridge_app` en la API y `devbridge_respaldo` en respaldos.
- **Neo4j 5 Enterprise**: `docker-compose.yml` escucha en `0.0.0.0:7687` y `0.0.0.0:7474`. Para acceso desde otros equipos se recomienda túnel seguro (Tailscale/SSH) o activar TLS directo (`bolt+s://`) siguiendo [deploy/README.md](deploy/README.md).
- El administrador puede inspeccionar el estado en vivo de ambas bases (host, usuario conectado, edición, versión y latencia, sin exponer contraseñas) en `GET /api/admin/db-status`.

## Cuentas de demostración

Todas usan la contraseña `Demo123!`:

| Rol | Correo |
|---|---|
| Administrador | `admin@devbridge.mx` |
| Cliente | `mariana@cafeteriaelparque.mx`, `roberto@logisticamaya.mx`, `fernanda@clinicadentalsonrie.mx`, `jorge@inmobiliariayuc.mx` |
| Desarrollador | `luis@devbridge.mx`, `sofia@devbridge.mx`, `diego@devbridge.mx`, `valeria@devbridge.mx`, `andres@devbridge.mx`, `camila@devbridge.mx` |
| Dual (Cliente + Desarrollador + Admin) | `prueba@devbridge.mx` |

Para crear un administrador en producción sin borrar datos:
```bash
ADMIN_NAME="Tu Nombre" ADMIN_EMAIL=admin@devbridge.mx ADMIN_PASSWORD='UnaClaveSegura123' npm run create-admin -w backend
```
