// ============================================================================
// DevBridge Studios — Esquema del grafo en Neo4j 5 Enterprise
// ============================================================================
// Ejecutar contra la base devbridge:
//   cypher-shell -d devbridge -u neo4j -p "$NEO4J_ADMIN_PASSWORD" -f database/neo4j/01_esquema.cypher
//
// Script idempotente: crea restricciones, índices, máquina de estados (:Phase)
// y garantiza la propiedad p.version para control de concurrencia optimista.
// ============================================================================

// 1. Restricciones de unicidad
CREATE CONSTRAINT user_id IF NOT EXISTS FOR (u:User) REQUIRE u.id IS UNIQUE;
CREATE CONSTRAINT user_email IF NOT EXISTS FOR (u:User) REQUIRE u.email IS UNIQUE;
CREATE CONSTRAINT project_id IF NOT EXISTS FOR (p:Project) REQUIRE p.id IS UNIQUE;
CREATE CONSTRAINT skill_name IF NOT EXISTS FOR (s:Skill) REQUIRE s.name IS UNIQUE;
CREATE CONSTRAINT phase_key IF NOT EXISTS FOR (ph:Phase) REQUIRE ph.key IS UNIQUE;
CREATE CONSTRAINT ticket_id IF NOT EXISTS FOR (t:Ticket) REQUIRE t.id IS UNIQUE;
CREATE CONSTRAINT deliverable_id IF NOT EXISTS FOR (d:Deliverable) REQUIRE d.id IS UNIQUE;
CREATE CONSTRAINT session_id IF NOT EXISTS FOR (s:Session) REQUIRE s.id IS UNIQUE;
CREATE CONSTRAINT notification_id IF NOT EXISTS FOR (n:Notification) REQUIRE n.id IS UNIQUE;
CREATE CONSTRAINT message_id IF NOT EXISTS FOR (m:Message) REQUIRE m.id IS UNIQUE;

// 2. Índices para filtros, búsquedas y ordenamientos frecuentes
CREATE INDEX session_token IF NOT EXISTS FOR (s:Session) ON (s.tokenHash);
CREATE INDEX session_prev IF NOT EXISTS FOR (s:Session) ON (s.prevHash);
CREATE INDEX reset_token IF NOT EXISTS FOR (r:PasswordReset) ON (r.tokenHash);
CREATE INDEX project_updated IF NOT EXISTS FOR (p:Project) ON (p.updatedAt);
CREATE INDEX project_version IF NOT EXISTS FOR (p:Project) ON (p.version);
CREATE INDEX ticket_status IF NOT EXISTS FOR (t:Ticket) ON (t.status);
CREATE INDEX ticket_created IF NOT EXISTS FOR (t:Ticket) ON (t.createdAt);
CREATE INDEX deliverable_status IF NOT EXISTS FOR (d:Deliverable) ON (d.status);
CREATE INDEX user_role IF NOT EXISTS FOR (u:User) ON (u.role);
CREATE INDEX user_status IF NOT EXISTS FOR (u:User) ON (u.status);
CREATE INDEX notification_created IF NOT EXISTS FOR (n:Notification) ON (n.createdAt);

// 3. Nodos de la máquina de estados del proyecto (:Phase)
MERGE (p1:Phase {key: 'SOLICITUD'})   SET p1.name = 'Solicitud',          p1.order = 1;
MERGE (p2:Phase {key: 'PUBLICADO'})   SET p2.name = 'Publicado (bounty)', p2.order = 2;
MERGE (p3:Phase {key: 'DESARROLLO'})  SET p3.name = 'En desarrollo',      p3.order = 3;
MERGE (p4:Phase {key: 'QA'})          SET p4.name = 'Control de calidad', p4.order = 4;
MERGE (p5:Phase {key: 'ENTREGADO'})   SET p5.name = 'Entregado',          p5.order = 5;
MERGE (p6:Phase {key: 'CANCELADO'})   SET p6.name = 'Cancelado',          p6.order = 6;

// 4. Transiciones permitidas entre fases
MATCH (a:Phase {key: 'SOLICITUD'}),  (b:Phase {key: 'PUBLICADO'})  MERGE (a)-[:NEXT]->(b);
MATCH (a:Phase {key: 'PUBLICADO'}),  (b:Phase {key: 'DESARROLLO'}) MERGE (a)-[:NEXT]->(b);
MATCH (a:Phase {key: 'DESARROLLO'}), (b:Phase {key: 'QA'})         MERGE (a)-[:NEXT]->(b);
MATCH (a:Phase {key: 'QA'}),         (b:Phase {key: 'ENTREGADO'})  MERGE (a)-[:NEXT]->(b);
MATCH (a:Phase {key: 'QA'}),         (b:Phase {key: 'DESARROLLO'}) MERGE (a)-[:REWORK]->(b);
MATCH (a:Phase {key: 'SOLICITUD'}),  (b:Phase {key: 'CANCELADO'})  MERGE (a)-[:CANCEL]->(b);
MATCH (a:Phase {key: 'PUBLICADO'}),  (b:Phase {key: 'CANCELADO'})  MERGE (a)-[:CANCEL]->(b);

// 5. Inicializar versión en proyectos existentes para bloqueo optimista
MATCH (p:Project) WHERE p.version IS NULL SET p.version = 1;
