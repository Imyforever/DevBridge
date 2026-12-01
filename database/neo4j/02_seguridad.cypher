// ============================================================================
// DevBridge Studios — Endurecimiento y RBAC en Neo4j 5 Enterprise
// ============================================================================
// Ejecutar OBLIGATORIAMENTE en la base de administración `system` con un usuario admin:
//
//   cypher-shell -d system -u neo4j -p "$NEO4J_ADMIN_PASSWORD" \
//   (en cypher-shell interactivo definir parámetros antes de ejecutar):
//     :param pass_app => 'CAMBIA_PASS_APP'
//     :param pass_analista => 'CAMBIA_PASS_ANALISTA'
//     :param pass_respaldo => 'CAMBIA_PASS_RESPALDO'
//     :source database/neo4j/02_seguridad.cypher
//
// O bien de forma automatizada mediante: npm run db:setup
//
// Principio de mínimo privilegio:
//   - app_backend : lectura y escritura de datos en `devbridge`, SIN gestión de esquema ni usuarios/roles.
//   - analista    : solo lectura en `devbridge`, con DENY sobre hashes sensibles y nodos Session/PasswordReset.
//   - respaldo    : lectura total en `devbridge` para exportación, SIN permisos de escritura.
// ============================================================================

// 1. Base de datos dedicada de la aplicación
CREATE DATABASE devbridge IF NOT EXISTS;

// 2. Creación idempotente de roles RBAC
CREATE ROLE app_backend IF NOT EXISTS;
CREATE ROLE analista IF NOT EXISTS;
CREATE ROLE respaldo IF NOT EXISTS;

// ----------------------------------------------------------------------------
// 3. Privilegios del rol app_backend (usado por la API Node.js)
// ----------------------------------------------------------------------------
// Permite conectarse únicamente a la base devbridge (no a system ni a otras bases)
GRANT ACCESS ON DATABASE devbridge TO app_backend;
// Permite recorrer y leer nodos, relaciones y propiedades del grafo devbridge
GRANT MATCH {*} ON GRAPH devbridge TO app_backend;
// Permite operaciones DML (CREATE, MERGE, SET, REMOVE, DELETE) sobre el grafo
// NOTA: NO se otorga INDEX MANAGEMENT, CONSTRAINT MANAGEMENT, USER MANAGEMENT ni ROLE MANAGEMENT
GRANT WRITE ON GRAPH devbridge TO app_backend;
// Permite registrar etiquetas, tipos de relación y propiedades nuevas (no índices ni restricciones)
GRANT NAME MANAGEMENT ON DATABASE devbridge TO app_backend;

// ----------------------------------------------------------------------------
// 4. Privilegios del rol analista (consultas BI/analítica sin datos sensibles)
// ----------------------------------------------------------------------------
// Permite conectarse a devbridge en modo lectura
GRANT ACCESS ON DATABASE devbridge TO analista;
// Permite recorrer y leer el grafo en general
GRANT MATCH {*} ON GRAPH devbridge TO analista;
// Bloquea explícitamente cualquier escritura o modificación del grafo
DENY WRITE ON GRAPH devbridge TO analista;
// Oculta propiedades criptográficas y credenciales en cualquier nodo del grafo
DENY READ {passwordHash, tokenHash, prevHash} ON GRAPH devbridge NODES * TO analista;
// Impide recorrer o leer nodos de sesión y tokens de recuperación de contraseña
DENY MATCH {*} ON GRAPH devbridge NODES Session, PasswordReset TO analista;

// ----------------------------------------------------------------------------
// 5. Privilegios del rol respaldo (exclusivo para software de backup)
// ----------------------------------------------------------------------------
// Permite conectarse a devbridge
GRANT ACCESS ON DATABASE devbridge TO respaldo;
// Permite lectura total de todos los nodos y relaciones para generar respaldos íntegros
GRANT MATCH {*} ON GRAPH devbridge TO respaldo;
// Impide cualquier escritura accidental durante la exportación
DENY WRITE ON GRAPH devbridge TO respaldo;

// ----------------------------------------------------------------------------
// 6. Usuarios nominales (contraseñas recibidas por parámetro $pass_*)
// ----------------------------------------------------------------------------
CREATE USER devbridge_app IF NOT EXISTS SET PASSWORD $pass_app CHANGE NOT REQUIRED;
GRANT ROLE app_backend TO devbridge_app;

CREATE USER devbridge_analista IF NOT EXISTS SET PASSWORD $pass_analista CHANGE NOT REQUIRED;
GRANT ROLE analista TO devbridge_analista;

CREATE USER devbridge_respaldo IF NOT EXISTS SET PASSWORD $pass_respaldo CHANGE NOT REQUIRED;
GRANT ROLE respaldo TO devbridge_respaldo;
