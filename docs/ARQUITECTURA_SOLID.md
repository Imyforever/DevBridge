# Arquitectura del Backend

El backend (`backend/src/`) está organizado por capas e inyección de dependencias armada desde `src/container.js`. Ningún servicio ni controlador importa directamente `config/neo4j.js`, `config/postgres.js`, el disco ni SDKs externos como Stripe o Nodemailer.

Para el detalle de seguridad y el formato de errores ver [docs/SEGURIDAD.md](SEGURIDAD.md).

## 1. Capas y estructura

```mermaid
flowchart TD
    Server["src/server.js (Express 5 + Helmet + Rate Limit)"]
    Container["src/container.js (createContainer)"]
    Routes["src/routes/index.js"]
    Controllers["src/controllers/"]
    Services["src/services/"]
    Policies["src/policies/ y src/security/"]
    Repos["src/repositories/"]
    Adapters["src/adapters/"]
    Neo4j[("Neo4j 5 Enterprise (config/neo4j.js + cypher/*)")]
    PG[("PostgreSQL Neon (config/postgres.js + sql/*)")]
    DualTx["config/dualTx.js (PG + Neo4j)"]
    Disk[("backend/storage/cv/<uuid>.pdf")]

    Server --> Container
    Server --> Routes
    Container --> Controllers
    Container --> Services
    Container --> Repos
    Container --> Adapters
    Routes --> Controllers
    Controllers --> Services
    Services --> Policies
    Services --> Repos
    Services --> DualTx
    Services --> Adapters
    Repos --> Neo4j
    Repos --> PG
    DualTx --> PG
    DualTx --> Neo4j
    Adapters --> Disk
```

### Qué hace cada carpeta

- `src/container.js`: crea los repositorios con `db` (Neo4j) y `pg` (PostgreSQL), configura `dualTx`, elige los adaptadores (`paymentGateway`, `fileStorage`, `urlTokens`, `mailer`, `realtime`) y arma servicios y controladores. Permite pasar `overrides` en las pruebas.
- `src/routes/index.js`: registra las rutas REST, el parser binario en `PUT /users/me/cv`, los limitadores de peticiones y los middlewares de autenticación, roles y CSRF.
- `src/controllers/`: 9 controladores (`auth`, `user`, `project`, `ticket`, `collab`, `analytics`, `public`, `finance`, `backup`). Validan `req.body`, `req.params` y `req.query` con esquemas Zod `.strict()` (`schemas.js`) y llaman al servicio correspondiente.
- `src/services/`: reglas de negocio (fases, enlaces opacos `ref`, aprobación de programadores, CV, límite de 3 proyectos activos, rotación de sesiones, analítica, auditoría, finanzas/billeteras/reembolsos y respaldos).
- `src/policies/` y `src/security/`: reglas puras de permisos (`roles.js`, `projectPolicy.js`, `ticketPolicy.js`) y firma/verificación de enlaces `ref` (`urlTokens.js`).
- `src/repositories/`: 11 repositorios — 7 sobre Neo4j (`src/cypher/`) y 4 sobre PostgreSQL (`src/sql/`: `financeRepository`, `walletRepository`, `auditRepository`, `backupRepository`) que devuelven objetos planos.
- `src/adapters/`: integraciones intercambiables para pagos (`stripeGateway.js`, `demoGateway.js`), guardado de PDF (`localFileStorage.js`), correo (`mailer.js`) y SSE (`realtime.js`).
- `src/utils/errors.js`: clases de error, códigos estándar y traductor `mapPgError` de SQLSTATE de PostgreSQL para que `errorHandler.js` responda siempre `{ error, code, details? }`.

## 2. Flujo de una petición

Ejemplo: un desarrollador aprobado reclama un proyecto (`POST /api/projects/:id/claim`):

1. `routes/index.js` y `middlewares/auth.js`: `rejectParameterPollution` descarta parámetros duplicados, `authenticate` valida el JWT, `requireRole('DEVELOPER')` revisa el rol y `sensitiveLimiter` aplica el límite de peticiones.
2. `projectController.js`: valida `req.params` con `idParamSchema` y llama a `projectService.claim(...)` y luego a `projectService.getProject(...)`.
3. `projectService.js`: verifica que el desarrollador esté `APPROVED`, abre una transacción dual con `dualTx` (PostgreSQL + Neo4j `writeTx`), revisa que tenga menos de 3 proyectos activos (`getActiveClaims`), ejecuta `claim` y `movePhase` hacia `DESARROLLO` en Neo4j, sincroniza `desarrollador_id` y billetera en PostgreSQL, notifica a los involucrados y emite `bounty:claimed` por SSE.
4. `projectPolicy.js` y `urlTokens.js`: `assertCanView` valida acceso, `redact` oculta `budget` y `commissionRate` al desarrollador, y `attachProjectRef` agrega el token `ref`.
5. `projectRepository.js` y `financeRepository.js`: ejecutan las consultas Cypher y SQL parametrizadas dentro de la transacción coordinada.

## 3. Principios SOLID en el proyecto

- Responsabilidad única (S): `roles.js` maneja la normalización de roles/estado; `projectPolicy.js` maneja visibilidad y censura de montos; `urlTokens.js` firma y verifica los `ref`; `localFileStorage.js` solo lee, guarda y borra PDFs validando UUID; `dualTx.js` coordina la atomicidad entre motores.
- Abierto/Cerrado (O): se pueden agregar nuevos adaptadores sin cambiar los servicios. Por ejemplo, `userService` usa `{ save, read, remove }` (`localFileStorage` en producción o `createInMemoryFileStorage` en pruebas) y `collabService` usa `{ mode, createCheckout, verifyWebhook }` (`stripeGateway` o `demoGateway`).
- Sustitución de Liskov (L): `createLocalFileStorage` y `createInMemoryFileStorage` cumplen las mismas validaciones (`assertSafePdfKey`) y devuelven `Buffer | null`; igual con `demoGateway` vs `stripeGateway` y los repositorios en memoria de los tests.
- Segregación de interfaces (I): cada controlador y servicio recibe solo los servicios o repositorios que ocupa.
- Inversión de dependencias (D): los servicios reciben sus dependencias por parámetro desde `container.js`, sin acoplarse directo al driver de Neo4j, al pool de PostgreSQL o a Stripe.

## 4. Pruebas sin base de datos

Gracias a la inyección de dependencias en `container.js` y los servicios, todas las pruebas unitarias, de concurrencia y de seguridad se ejecutan con repositorios en memoria sin conectarse a Neo4j ni PostgreSQL:

```bash
npm test -w backend
```
