# Funcionamiento de DevBridge Studios

Documento de diseño y funcionamiento de DevBridge para Bases de Datos Avanzadas. Explica la arquitectura políglota (**PostgreSQL + Neo4j 5 Enterprise**), la división de responsabilidades entre bases, el modelo de datos, las transacciones (simples y duales), el control de concurrencia, la seguridad (RBAC/RLS) y el sistema de respaldos.

## 1. Introducción y roles

DevBridge Studios es una plataforma para una agencia de software tipo drop-servicing. Los clientes envían solicitudes, el administrador define la comisión y publica el proyecto, un desarrollador aprobado lo reclama y entrega, y tras la aprobación en QA y el pago del cliente se liquida automáticamente el pago neto a la billetera del desarrollador.

| Rol | Qué hace |
|---|---|
| Cliente | Cotiza en el sitio público, envía solicitudes, sigue fases, abre tickets, conversa en chat, paga (Stripe/demo) y califica al desarrollador. |
| Desarrollador | Sube su CV, espera aprobación, consulta la bolsa ordenada por habilidades, reclama proyectos (máx. 3 activos), envía entregables, consulta su billetera y solicita retiros. |
| Administrador | Aprueba programadores y proyectos, asigna desarrolladores, revisa entregables en QA, gestiona finanzas/retiros, consulta el grafo, revisa auditoría y administra respaldos. |

### Ciclo de vida de un proyecto

```
SOLICITUD -> PUBLICADO -> DESARROLLO -> QA -> ENTREGADO
    |            |            ^          |
    +-> CANCELADO <-+         +-- REWORK +
```

Cuando un proyecto cumple ambas condiciones (**ENTREGADO** en Neo4j y **PAGADO** en PostgreSQL, sin importar cuál ocurra primero), el backend ejecuta `devbridge.fn_liquidar_proyecto(proyecto_id)` para abonar el `pago_neto` a la billetera del desarrollador exactamente una vez.

## 2. Arquitectura políglota: por qué dos bases de datos y qué vive en cada una

Cada motor resuelve el tipo de problema para el que fue diseñado:

| Dominio | Base de datos | Motivo técnico |
|---|---|---|
| Habilidades, afinidades (`RELATED_TO`), matchmaking, recomendaciones colaborativas, brecha de habilidades (`shortestPath`), máquina de fases (`:Phase`), chat, tickets y sesiones | **Neo4j 5 Enterprise** (Docker + RBAC) | Consultas de vecindad y caminos de longitud variable sin encadenar múltiples `JOIN` ni CTEs recursivos. |
| Datos financieros de proyectos (`proyectos_fin`), pagos (`pagos`), billeteras (`billeteras`), movimientos contables (`movimientos`), retiros (`retiros`), bitácora de auditoría (`auditoria`) y respaldos (`respaldos`) | **PostgreSQL 16** (Neon remoto) | Aritmética decimal exacta (`numeric(12,2)`), integridad referencial (`FK`), restricciones `CHECK (saldo >= 0)`, bloqueo pesimista `SELECT ... FOR UPDATE`, tablas append-only con triggers, vistas agregadas y Row Level Security (RLS). |

### Sincronización de identidad

La tabla `devbridge.usuarios` en PostgreSQL actúa como espejo mínimo (`id`, `email`, `nombre`, `rol`) de los nodos `:User` de Neo4j, compartiendo exactamente el mismo UUID. Así todas las llaves foráneas financieras (`cliente_id`, `desarrollador_id`, `resuelto_por`, `usuario_id`) mantienen integridad referencial estricta en PostgreSQL sin acoplarse a credenciales ni perfiles técnicos.

## 3. Modelo relacional en PostgreSQL (`database/postgres/`)

El esquema `devbridge` se define en `database/postgres/01_esquema.sql` con comentarios `COMMENT ON` (diccionario de datos) y tipos `ENUM` para estados:

- `usuarios`: espejo de identidad de Neo4j.
- `proyectos_fin`: `presupuesto > 0`, `comision_pct` entre `0.050` y `0.500`, `pago_neto`, `estado_pago`, bandera idempotente `liquidado`, `version`.
- `pagos`: reemplaza al antiguo nodo `:Payment` de Neo4j; `session_id UNIQUE` garantiza webhooks de Stripe y pagos demo idempotentes.
- `billeteras`: un registro por desarrollador con `CHECK (saldo >= 0)` y `version`.
- `retiros`: solicitudes `SOLICITADO` → `APROBADO` | `RECHAZADO`, con índice parcial `idx_retiros_solicitados` sobre `WHERE estado = 'SOLICITADO'`.
- `movimientos`: libro mayor contable **append-only** (`ABONO` o `RETIRO` con `saldo_resultante`).
- `auditoria`: bitácora **append-only** de eventos de seguridad, negocio e inconsistencias duales.
- `respaldos`: historial de corridas de backup (`postgresql` / `neo4j`, tamaño, `sha256`, destino y estado).

### Inmutabilidad, vistas y funciones PL/pgSQL

- **Triggers append-only**: `trg_auditoria_append_only` y `trg_movimientos_append_only` bloquean cualquier `UPDATE` o `DELETE` lanzando `SQLSTATE 55000`.
- **Vistas**: `v_resumen_financiero` (ingresos, comisiones, pagos pendientes, saldo total en billeteras y retiros pendientes) y `v_ganancias_desarrollador` (agregados por desarrollador sin exponer `email`).
- **Funciones transaccionales**:
  - `fn_liquidar_proyecto(proyecto_id)`: bloquea `proyectos_fin` y `billeteras` con `SELECT ... FOR UPDATE`, abona `pago_neto`, inserta el `ABONO` en `movimientos` y marca `liquidado = true`. Si ya estaba liquidado, regresa sin duplicar.
  - `fn_resolver_retiro(retiro_id, admin_id, aprobar, nota)`: bloquea `retiros` y `billeteras` con `FOR UPDATE`, valida estado y saldo, y lanza excepciones con SQLSTATE propios (`DB001` → `409 SALDO_INSUFICIENTE`, `DB002` → `409 RETIRO_YA_RESUELTO`, `DB404` → `404 NOT_FOUND`).
  - `fn_reembolsar_pago(pago_id, motivo)`: bloquea `pagos` y `proyectos_fin` con `FOR UPDATE`, marca el pago y `proyectos_fin.estado_pago` como `REEMBOLSADO` (incrementando `version`) y lanza `DB004` (`409 CONFLICT`) si el pago no estaba en estado `PAGADO` o `DB404` (`404 NOT_FOUND`) si no existe. En el backend se coordina con `dualTx` para sincronizar `p.paid = false` en Neo4j.

## 4. Transacciones y consistencia dual (`postgres.js` y `dualTx.js`)

1. **PostgreSQL (`src/config/postgres.js`)**:
   - Pool `pg` (`max: 10`, SSL automático para Neon/`sslmode=require`, `statement_timeout` de 15 s).
   - Helper `tx(fn, { isolation })` con `BEGIN / COMMIT / ROLLBACK` y reintento automático (hasta 3 intentos con espera exponencial) ante errores transitorios `40001` (`serialization_failure`) y `40P01` (`deadlock_detected`).
2. **Neo4j (`src/config/neo4j.js`)**:
   - `writeTx(fn)` ejecuta múltiples consultas Cypher dentro de una única transacción administrada (`session.executeWrite`).
3. **Coordinación entre ambas bases (`src/config/dualTx.js`)**:
   - Operaciones como aprobar proyecto, reclamar/asignar, confirmar pago y liquidar proyecto usan `dualTx(async ({ pg, neo }) => ...)`.
   - Orden: abre transacción en PostgreSQL → ejecuta `writeTx` de Neo4j dentro → confirma PostgreSQL al final.
   - Si Neo4j falla, PostgreSQL hace `ROLLBACK` y ambas bases permanecen intactas.
   - **Limitación sin 2PC (Two-Phase Commit)**: si Neo4j ya confirmó y el `COMMIT` final de PostgreSQL falla por caída de red, no existe rollback distribuido automático en Neo4j. Para mitigarlo, `dualTx` registra inmediatamente un evento `INCONSISTENCIA_DUAL` en `devbridge.auditoria` (vía nueva conexión) para detección y conciliación operativa, y propaga el error.

## 5. Control de concurrencia

| Escenario | Motor y mecanismo | Resultado ante conflicto |
|---|---|---|
| 5 desarrolladores reclaman el mismo proyecto simultáneamente | **Neo4j**: `CLAIM_PROJECT` ejecuta `SET p.updatedAt = datetime()` al inicio de la transacción para adquirir el candado exclusivo de escritura sobre el nodo antes de validar que siga en `PUBLICADO` y sin `:CLAIMED`. | 1 éxito, 4 respuestas `409 CONFLICT`. |
| 5 retiros simultáneos cuya suma supera el saldo | **PostgreSQL**: `requestWithdrawal` y `fn_resolver_retiro` bloquean la fila de `billeteras` con `SELECT ... FOR UPDATE`, validan saldo disponible (`saldo - pendientes`) y además la columna tiene `CHECK (saldo >= 0)`. | Nunca queda saldo negativo; excedentes reciben `409 SALDO_INSUFICIENTE`. |
| 2 administradores aprueban el mismo retiro al mismo tiempo | **PostgreSQL**: `fn_resolver_retiro` bloquea `retiros` con `FOR UPDATE` antes de validar `estado = 'SOLICITADO'`. | 1 éxito, el segundo recibe `409 RETIRO_YA_RESUELTO`. |
| 2 ediciones o transiciones concurrentes del mismo proyecto | **Neo4j**: bloqueo optimista mediante la propiedad `p.version` verificada e incrementada atómicamente en `UPDATE_PROJECT` y `MOVE_PHASE`. | 1 éxito, el segundo recibe `409 CONFLICTO_VERSION`. |

Estos escenarios se demuestran en vivo con `npm run demo:concurrencia`.

## 6. Seguridad (RBAC en Neo4j Enterprise y Roles/RLS en PostgreSQL)

### PostgreSQL (`database/postgres/02_seguridad.sql`)

- `REVOKE ALL ON SCHEMA public FROM PUBLIC` y `statement_timeout` / `lock_timeout` por rol.
- **`devbridge_owner`**: dueño del esquema (solo migraciones/DDL).
- **`devbridge_app`**: cuenta usada por Express; `SELECT/INSERT/UPDATE` en tablas operativas, estrictamente `SELECT/INSERT` en `auditoria` y `movimientos`, `EXECUTE` en las dos funciones PL/pgSQL y sin DDL.
- **`devbridge_analista`**: solo lectura en `v_resumen_financiero`, `v_ganancias_desarrollador` y columnas no sensibles (`GRANT SELECT (id, nombre, rol, creado_en) ON usuarios` sin `email`; `auditoria` sin `ip`). Row Level Security (RLS) habilitado en `billeteras`, `movimientos` y `retiros` bloquea el acceso directo a filas individuales (`USING (false)`).
- **`devbridge_respaldo`**: lectura total exclusiva para `pg_dump` (políticas RLS explícitas para compatibilidad con entornos administrados como Neon).

### Neo4j 5 Enterprise (`database/neo4j/02_seguridad.cypher`)

- Base dedicada `devbridge`.
- **`app_backend` (`devbridge_app`)**: `ACCESS`, `MATCH {*}` y `WRITE` en el grafo `devbridge`; sin gestión de índices, constraints, usuarios ni roles.
- **`analista` (`devbridge_analista`)**: solo lectura con `DENY WRITE`, `DENY READ {passwordHash, tokenHash, prevHash}` en todos los nodos y `DENY MATCH {*}` sobre `Session` y `PasswordReset`.
- **`respaldo` (`devbridge_respaldo`)**: lectura total con `DENY WRITE` para exportación segura.

### Seguridad de la aplicación

Sesiones con access token JWT (15 min) + refresh token rotativo en cookie `httpOnly`/`SameSite=Strict`, header anti-CSRF `X-DevBridge-Client: 1`, enlaces opacos `ref` cifrados con AES-256-GCM, Zod `.strict()`, rechazo de HPP, PDFs validados por firma `%PDF-`, Helmet CSP y firmas verificadas en webhooks de Stripe. Detalle completo en [docs/SEGURIDAD.md](docs/SEGURIDAD.md).

## 7. Software de respaldo y recuperación (`backupService.js`)

El servicio `backend/src/services/backupService.js` se ejecuta desde el panel de administración (`POST /api/admin/backups`, respuesta `202` asíncrona), desde CLI (`npm run backup`) o de forma programada mediante `node-cron` si `BACKUP_CRON` está configurado:

1. **PostgreSQL**: ejecuta `pg_dump -Fc` con `PG_BACKUP_URL` (`devbridge_respaldo`) hacia `BACKUP_DIR/postgres/devbridge-AAAAMMDD-HHMM.dump`, calcula `SHA-256` y tamaño, aplica retención (`BACKUP_RETENTION`, default 7) y, si `PG_REPLICA_URL` está definida, replica el volcado automáticamente en una segunda instancia remota con `pg_restore --clean --if-exists`.
2. **Neo4j**: se conecta por driver con `devbridge_respaldo`, exporta nodos y relaciones en lotes `UNWIND` hacia un archivo `.cypher.gz` comprimido con gzip en `BACKUP_DIR/neo4j/`, calcula `SHA-256`, aplica retención y, si `AURA_*` está configurada, replica el grafo completo hacia Neo4j AuraDB por lotes.
3. **Bitácora**: cada ejecución queda registrada en `devbridge.respaldos` (`EN_CURSO` → `OK` | `ERROR`).
4. **Restauración**: `npm run restore -- --motor postgres|neo4j --archivo <ruta> --si` valida confirmación explícita `--si` antes de sobrescribir la base destino.

## 8. Modelo de grafo en Neo4j y consultas principales

```mermaid
graph LR
  C((Client)) -- REQUESTED --> P((Project))
  A((Admin)) -- APPROVED --> P
  D((Developer)) -- CLAIMED --> P
  D -- HAS_SKILL --> S((Skill))
  P -- REQUIRES --> S
  S -- RELATED_TO --> S
  P -- IN_PHASE --> PH((Phase))
  P -- PASSED_THROUGH --> PH
  PH -- NEXT / REWORK / CANCEL --> PH
  C -- OPENED --> T((Ticket))
  T -- ABOUT --> P
  T -- RAISED_IN --> PH
  D -- SUBMITTED --> DL((Deliverable))
  DL -- FOR --> P
  C -- RATED --> D
  U((User)) -- WROTE --> M((Message))
  M -- IN --> P
  U -- HAS_SESSION --> SE((Session))
  U -- HAS_NOTIFICATION --> N((Notification))
```

Consultas principales en `backend/src/cypher/` (todas parametrizadas y con `LIMIT`): `MATCH_DEVELOPERS`, `RECOMMENDED_BOUNTIES`, `COLLABORATIVE`, `SKILL_GAP` (`shortestPath` sobre `RELATED_TO`), `WORKFLOW_PATH`, `TICKET_TRACE`, `BOTTLENECKS`, `PROFITABILITY`, `TOP_DEVELOPERS`, `CONNECTION_PATH` y `neighborhood(depth)`.

## 9. Endpoints principales (`/api`)

- **Públicos**: `GET /health`, `GET /public/stats`, `POST /public/estimate`, `GET /skills`, `GET /config`.
- **Autenticación y tiempo real**: `/auth/*`, `POST /events/ticket`, `GET /events`.
- **Usuarios, CV y aprobación**: `/users/*`, `/admin/developers/pending`, `/admin/users/:id/approve|reject`, `/skills`.
- **Proyectos, entregables, tickets y colaboración**: `/projects/*`, `/projects/by-ref/:ref`, `/deliverables/*`, `/tickets/*`, `POST /webhooks/stripe`.
- **Finanzas y billeteras (PostgreSQL)**:
  - Admin: `GET /finance/summary`, `GET /finance/payments`, `POST /finance/payments/:id/refund`, `GET /finance/wallets`, `GET /finance/withdrawals`, `POST /finance/withdrawals/:id/approve`, `POST /finance/withdrawals/:id/reject`.
  - Desarrollador aprobado: `GET /me/wallet`, `POST /me/withdrawals`.
- **Auditoría, respaldos y estado de conexiones (Admin)**: `GET /audit`, `GET /admin/backups`, `POST /admin/backups`, `GET /admin/db-status`, `/analytics/*`, `/graph/*`.
