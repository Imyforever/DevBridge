// Restricciones e índices del modelo en Neo4j (idempotente; sincronizado con database/neo4j/01_esquema.cypher).
export const SCHEMA = [
  'CREATE CONSTRAINT user_id IF NOT EXISTS FOR (u:User) REQUIRE u.id IS UNIQUE',
  'CREATE CONSTRAINT user_email IF NOT EXISTS FOR (u:User) REQUIRE u.email IS UNIQUE',
  'CREATE CONSTRAINT project_id IF NOT EXISTS FOR (p:Project) REQUIRE p.id IS UNIQUE',
  'CREATE CONSTRAINT skill_name IF NOT EXISTS FOR (s:Skill) REQUIRE s.name IS UNIQUE',
  'CREATE CONSTRAINT phase_key IF NOT EXISTS FOR (ph:Phase) REQUIRE ph.key IS UNIQUE',
  'CREATE CONSTRAINT ticket_id IF NOT EXISTS FOR (t:Ticket) REQUIRE t.id IS UNIQUE',
  'CREATE CONSTRAINT deliverable_id IF NOT EXISTS FOR (d:Deliverable) REQUIRE d.id IS UNIQUE',
  'CREATE CONSTRAINT session_id IF NOT EXISTS FOR (s:Session) REQUIRE s.id IS UNIQUE',
  'CREATE CONSTRAINT notification_id IF NOT EXISTS FOR (n:Notification) REQUIRE n.id IS UNIQUE',
  'CREATE CONSTRAINT message_id IF NOT EXISTS FOR (m:Message) REQUIRE m.id IS UNIQUE',
  'CREATE INDEX session_token IF NOT EXISTS FOR (s:Session) ON (s.tokenHash)',
  'CREATE INDEX session_prev IF NOT EXISTS FOR (s:Session) ON (s.prevHash)',
  'CREATE INDEX reset_token IF NOT EXISTS FOR (r:PasswordReset) ON (r.tokenHash)',
  'CREATE INDEX project_updated IF NOT EXISTS FOR (p:Project) ON (p.updatedAt)',
  'CREATE INDEX project_version IF NOT EXISTS FOR (p:Project) ON (p.version)',
  'CREATE INDEX ticket_status IF NOT EXISTS FOR (t:Ticket) ON (t.status)',
  'CREATE INDEX ticket_created IF NOT EXISTS FOR (t:Ticket) ON (t.createdAt)',
  'CREATE INDEX deliverable_status IF NOT EXISTS FOR (d:Deliverable) ON (d.status)',
  'CREATE INDEX user_role IF NOT EXISTS FOR (u:User) ON (u.role)',
  'CREATE INDEX user_status IF NOT EXISTS FOR (u:User) ON (u.status)',
  'CREATE INDEX notification_created IF NOT EXISTS FOR (n:Notification) ON (n.createdAt)',
];

// Máquina de estados del proyecto modelada como grafo
export const PHASES = [
  { key: 'SOLICITUD', name: 'Solicitud', order: 1 },
  { key: 'PUBLICADO', name: 'Publicado (bounty)', order: 2 },
  { key: 'DESARROLLO', name: 'En desarrollo', order: 3 },
  { key: 'QA', name: 'Control de calidad', order: 4 },
  { key: 'ENTREGADO', name: 'Entregado', order: 5 },
  { key: 'CANCELADO', name: 'Cancelado', order: 6 },
];

export const TRANSITIONS = [
  ['SOLICITUD', 'NEXT', 'PUBLICADO'],
  ['PUBLICADO', 'NEXT', 'DESARROLLO'],
  ['DESARROLLO', 'NEXT', 'QA'],
  ['QA', 'NEXT', 'ENTREGADO'],
  ['QA', 'REWORK', 'DESARROLLO'],
  ['SOLICITUD', 'CANCEL', 'CANCELADO'],
  ['PUBLICADO', 'CANCEL', 'CANCELADO'],
];
