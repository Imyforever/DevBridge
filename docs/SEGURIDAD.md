# Seguridad del Backend

Este documento resume las amenazas principales contempladas en el backend y dónde está implementada cada defensa, además del contrato de errores de la API.

## 1. Amenazas y defensas

| Amenaza | Defensa implementada | Archivos |
|---|---|---|
| Inyección Cypher y SQL | Todas las consultas usan parámetros (`$param` en `neo4j-driver` y `$1, $2` en `pg`). La profundidad en `neighborhood(depth)` se valida como entero estricto en `1..3` antes de armar la consulta. | `backend/src/cypher/*.js`, `backend/src/sql/*.js`, `backend/src/config/neo4j.js`, `backend/src/config/postgres.js` |
| Privilegios excesivos en bases de datos | Mínimo privilegio en ambos motores: roles PostgreSQL (`devbridge_app` sin DDL y append-only en `auditoria`/`movimientos`, `devbridge_analista` con `GRANT` por columna sin `email`/`ip` y RLS `USING (false)`, `devbridge_respaldo` solo lectura) y RBAC Neo4j 5 Enterprise (`app_backend`, `analista` con `DENY READ/MATCH`, `respaldo`). | `database/postgres/02_seguridad.sql`, `database/neo4j/02_seguridad.cypher` |
| IDOR y enumeración de URLs de proyectos | Cada proyecto incluye `ref`: JWT HS256 con `{ pid, uid }` cifrado con AES-256-GCM, `issuer: 'devbridge'`, `audience: 'devbridge-url'` y 30 días de vigencia. `GET /api/projects/by-ref/:ref` valida firma, vigencia (`410 LINK_EXPIRED`) y que `uid === req.user.sub` en tiempo constante (`404 LINK_INVALID`). | `backend/src/security/urlTokens.js`, `backend/src/services/projectService.js`, `backend/src/services/analyticsService.js`, `backend/src/services/notifier.js` |
| IDOR en recursos con `:id` | Cada endpoint verifica propiedad o rol antes de leer o editar (`assertCanView`, `assertCanEdit`, `assertCanDelete`, `assertIsParticipant`, `ticketPolicy`, `clientId` en pagos/reseñas). En `GET /api/users/:id/cv` solo el dueño o `ADMIN` descargan (los demás reciben `404`). | `backend/src/policies/projectPolicy.js`, `backend/src/policies/ticketPolicy.js`, `backend/src/services/userService.js`, `backend/src/services/collabService.js` |
| Programadores sin aprobar en la bolsa | Quien se registra como `DEVELOPER` nace con `status = 'PENDING'`. Mientras no sea `APPROVED`, reclamar, entregar o ver la bolsa devuelve `403 PENDING_APPROVAL` (validado en políticas, servicios y Cypher). | `backend/src/policies/roles.js`, `backend/src/services/userService.js`, `backend/src/services/projectService.js`, `backend/src/cypher/projects.js` |
| Archivos maliciosos y Path Traversal en CV | `PUT /api/users/me/cv` usa `express.raw` solo en esa ruta, exige `application/pdf`, máximo 5 MB (`413 FILE_TOO_LARGE`) y firma `%PDF-` (`400 FILE_INVALID`). `X-File-Name` se sanea y recorta a 100 chars. Se guarda fuera de carpetas públicas en `backend/storage/cv/<uuid>.pdf` validando UUID v4 y `path.resolve`. Se descarga con `Content-Disposition: attachment`, `nosniff` y `no-store`. | `backend/src/adapters/storage/localFileStorage.js`, `backend/src/services/userService.js`, `backend/src/controllers/userController.js`, `backend/src/controllers/schemas.js` |
| Mass Assignment | Todos los esquemas Zod usan `.strict()` y rechazan campos extra (como `role` o `status` en `PATCH /api/users/me`). El registro público prohíbe el rol `ADMIN`. | `backend/src/controllers/schemas.js`, `backend/src/services/authService.js` |
| HTTP Parameter Pollution (HPP) | `rejectParameterPollution` rechaza query params duplicados o anidados con `400 VALIDATION`. Todos los `params` y `query` pasan por Zod. | `backend/src/middlewares/auth.js`, `backend/src/controllers/schemas.js`, `backend/src/routes/index.js` |
| Robo o falsificación de JWT y sesión | Access token corto (15 min) con `HS256`, `issuer` y `audience`. Refresh token rotativo de 30 días en cookie `httpOnly`, `Secure` en producción, `SameSite=Strict` y `path: '/api/auth'`. En Neo4j solo se guarda el SHA-256 (`tokenHash` y `prevHash`); si se reusa un token viejo se revoca la sesión. | `backend/src/middlewares/auth.js`, `backend/src/services/authService.js`, `backend/src/cypher/auth.js` |
| CSRF | Además de `SameSite=Strict`, `/auth/refresh` y `/auth/logout` exigen el header `X-DevBridge-Client: 1` verificado con `timingSafeEqualStr`. | `backend/src/middlewares/auth.js`, `backend/src/routes/index.js` |
| Enumeración, fuerza bruta y timing attacks | `login` siempre ejecuta `bcrypt.compare` (con `DUMMY_HASH` si no existe el correo) y responde igual. `forgotPassword` siempre devuelve `{ ok: true }`. Tras 5 fallos se bloquea 15 minutos (`423`) y se audita. Tokens, tickets SSE y `uid` se comparan con `crypto.timingSafeEqual`. | `backend/src/services/authService.js`, `backend/src/utils/crypto.js`, `backend/src/security/urlTokens.js`, `backend/src/sse/hub.js` |
| DoS por payload, flooding o SSE | Límite JSON de `200kb`, límite de `5mb` solo en CV, topes de longitud en Zod, `express-rate-limit` por ruta (`RATE_LIMIT`), tickets SSE de un solo uso (30 s) y máximo 5 conexiones SSE por usuario. | `backend/src/server.js`, `backend/src/routes/index.js`, `backend/src/sse/hub.js` |
| XSS, Clickjacking y headers | `app.disable('x-powered-by')`, Helmet con CSP (`default-src 'self'`, `script-src 'self'`, `frame-ancestors 'none'`), `nosniff`, `Referrer-Policy: no-referrer`, COOP/CORP, `Permissions-Policy` y CORS restringido. Entregables validados con `^https?$`. | `backend/src/server.js`, `backend/src/controllers/schemas.js` |
| Fuga de datos en errores y logs | `errorHandler` devuelve `{ error, code, details? }` en español sin stack traces ni errores crudos de Neo4j. La auditoría no guarda contraseñas ni tokens. | `backend/src/utils/errors.js`, `backend/src/middlewares/errorHandler.js`, `backend/src/services/auditService.js` |
| Suplantación de webhook de pagos | `/api/webhooks/stripe` recibe `express.raw` y verifica la firma `stripe-signature` antes de confirmar el pago de forma idempotente. | `backend/src/server.js`, `backend/src/adapters/payments/stripeGateway.js`, `backend/src/services/collabService.js` |

## 2. Contrato de errores

Toda respuesta de error de la API devuelve JSON con esta forma:

```json
{
  "error": "Mensaje claro en español",
  "code": "CODIGO_DEL_CONTRATO",
  "details": []
}
```

| Código | HTTP típico | Cuándo ocurre |
|---|---|---|
| `NOT_FOUND` | 404 | Recurso inexistente o descarga de CV ajeno. |
| `UNAUTHORIZED` | 401 | Falta token Bearer, token vencido, credenciales malas o ticket SSE inválido. |
| `FORBIDDEN` | 403 | El usuario o rol activo no tiene permiso o falta el header anti-CSRF. |
| `VALIDATION` | 400 | Error de esquema Zod (incluye `details`), JSON inválido, HPP o ID con formato inválido. |
| `CONFLICT` | 409 | Correo duplicado, proyecto ya reclamado, pago no reembolsable o restricción única. |
| `SALDO_INSUFICIENTE` | 409 | Solicitud o aprobación de retiro que supera el saldo disponible en billetera (SQLSTATE `DB001`). |
| `RETIRO_YA_RESUELTO` | 409 | Intento de aprobar/rechazar un retiro ya resuelto (SQLSTATE `DB002`). |
| `CONFLICTO_VERSION` | 409 | Bloqueo optimista en Neo4j: la versión del proyecto cambió antes de guardar. |
| `RATE_LIMIT` | 429 / 423 | Límite de peticiones, bloqueo temporal de cuenta o límite de conexiones SSE. |
| `SERVER` | 500 | Error interno inesperado (mensaje genérico). |
| `DB_UNAVAILABLE` | 503 | PostgreSQL o Neo4j no disponible / timeout de consulta. |
| `LINK_INVALID` | 404 | Enlace `ref` alterado, malformado o de otro usuario. |
| `LINK_EXPIRED` | 410 | Enlace `ref` vencido (30 días). |
| `PENDING_APPROVAL` | 403 | Programador con `status` en `PENDING` o `REJECTED`. |
| `FILE_INVALID` | 400 | El archivo no es `application/pdf` o no empieza con `%PDF-`. |
| `FILE_TOO_LARGE` | 413 | El archivo o cuerpo supera el límite (5 MB CV, 200 KB JSON). |
