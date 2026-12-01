// Consultas Cypher de usuarios, aprobación de programadores, CV y habilidades.
// Modelo: (:User:Client|:User:Developer|:User:Admin), (:Developer)-[:HAS_SKILL {level}]->(:Skill)
// Un usuario puede tener varios roles en u.roles (lista) además de u.role (rol por defecto).
// Estado de aprobación (u.status): 'PENDING' | 'APPROVED' | 'REJECTED' (sin valor = 'APPROVED').

const PUBLIC_USER =
  "u {.id, .name, .email, .role, roles: coalesce(u.roles, [u.role]), status: coalesce(u.status, 'APPROVED'), .rejectionReason, .company, .bio, .rating, .ratingCount, .available, hasCv: (u.cvFile IS NOT NULL), .cvName, .cvUploadedAt, .createdAt, .lastLoginAt}";

export const CREATE_USER = `
CREATE (u:User {
  id: randomUUID(), name: $name, email: toLower($email), passwordHash: $passwordHash,
  role: $role, roles: [$role],
  status: coalesce($status, CASE WHEN $role = 'DEVELOPER' THEN 'PENDING' ELSE 'APPROVED' END),
  company: $company, bio: $bio, createdAt: datetime()
})
FOREACH (_ IN CASE WHEN $role = 'CLIENT' THEN [1] ELSE [] END | SET u:Client)
FOREACH (_ IN CASE WHEN $role = 'DEVELOPER' THEN [1] ELSE [] END | SET u:Developer, u.rating = 5.0, u.available = true)
FOREACH (_ IN CASE WHEN $role = 'ADMIN' THEN [1] ELSE [] END | SET u:Admin)
RETURN ${PUBLIC_USER} AS user`;

export const FIND_BY_EMAIL = `
MATCH (u:User {email: toLower($email)})
RETURN u {.*, roles: coalesce(u.roles, [u.role]), status: coalesce(u.status, 'APPROVED'), hasCv: (u.cvFile IS NOT NULL)} AS user`;

export const GET_USER = `
MATCH (u:User {id: $id})
OPTIONAL MATCH (u)-[h:HAS_SKILL]->(s:Skill)
WITH u, h, s ORDER BY s.name
RETURN ${PUBLIC_USER} AS user,
       collect(CASE WHEN s IS NULL THEN null ELSE {name: s.name, category: s.category, level: h.level} END) AS skills`;

export const LIST_USERS = `
MATCH (u:User)
WHERE $role IS NULL OR $role IN coalesce(u.roles, [u.role])
OPTIONAL MATCH (u)-[h:HAS_SKILL]->(s:Skill)
WITH u, collect(CASE WHEN s IS NULL THEN null ELSE {name: s.name, level: h.level} END) AS skills
OPTIONAL MATCH (u)-[:REQUESTED|CLAIMED]-(p:Project)
RETURN ${PUBLIC_USER} AS user, skills, count(p) AS projects
ORDER BY user.role, user.name
LIMIT 500`;

export const LIST_PENDING_DEVELOPERS = `
MATCH (u:User)
WHERE 'DEVELOPER' IN coalesce(u.roles, [u.role]) AND u.status = 'PENDING'
OPTIONAL MATCH (u)-[h:HAS_SKILL]->(s:Skill)
WITH u, h, s ORDER BY s.name
WITH u, collect(CASE WHEN s IS NULL THEN null ELSE {name: s.name, category: s.category, level: h.level} END) AS skills
RETURN u.id AS id, u.name AS name, u.email AS email, u.createdAt AS createdAt,
       u.bio AS bio, skills, (u.cvFile IS NOT NULL) AS hasCv,
       u.cvName AS cvName, u.cvUploadedAt AS cvUploadedAt, u.status AS status
ORDER BY u.createdAt ASC
LIMIT 200`;

export const SET_USER_STATUS = `
MATCH (u:User {id: $id})
SET u.status = $status,
    u.rejectionReason = $reason,
    u.statusUpdatedAt = datetime(),
    u.statusUpdatedBy = $adminId
WITH u
OPTIONAL MATCH (u)-[h:HAS_SKILL]->(s:Skill)
WITH u, h, s ORDER BY s.name
RETURN ${PUBLIC_USER} AS user,
       collect(CASE WHEN s IS NULL THEN null ELSE {name: s.name, category: s.category, level: h.level} END) AS skills`;

export const SET_USER_CV = `
MATCH (u:User {id: $id})
SET u.cvFile = $cvFile,
    u.cvName = $cvName,
    u.cvUploadedAt = datetime()
RETURN ${PUBLIC_USER} AS user`;

export const GET_USER_CV = `
MATCH (u:User {id: $id})
RETURN u.id AS id, u.cvFile AS cvFile, u.cvName AS cvName, u.cvUploadedAt AS cvUploadedAt`;

export const CLEAR_USER_CV = `
MATCH (u:User {id: $id})
REMOVE u.cvFile, u.cvName, u.cvUploadedAt
RETURN ${PUBLIC_USER} AS user`;

export const UPDATE_USER = `
MATCH (u:User {id: $id})
SET u.name = coalesce($name, u.name),
    u.company = coalesce($company, u.company),
    u.bio = coalesce($bio, u.bio),
    u.available = CASE WHEN u:Developer THEN coalesce($available, u.available) ELSE u.available END
RETURN ${PUBLIC_USER} AS user`;

export const ACTIVE_WORK = `
MATCH (u:User {id: $id})-[r:REQUESTED|CLAIMED]->(p:Project)-[:IN_PHASE]->(ph:Phase)
WHERE (type(r) = 'CLAIMED' AND ph.key IN ['DESARROLLO', 'QA'])
   OR (type(r) = 'REQUESTED' AND ph.key IN ['PUBLICADO', 'DESARROLLO', 'QA', 'ENTREGADO'])
RETURN count(p) AS active`;

// Borra al usuario con sus datos propios; para clientes, también sus solicitudes no aprobadas o canceladas.
// Cada borrado va en su propia subconsulta para no generar un producto cartesiano.
export const DELETE_USER = `
MATCH (u:User {id: $id})
CALL (u) { MATCH (u)-[:HAS_SESSION|HAS_NOTIFICATION|HAS_RESET]->(x) WHERE x:Session OR x:Notification OR x:PasswordReset DETACH DELETE x }
CALL (u) { MATCH (u)-[:OPENED]->(t:Ticket) DETACH DELETE t }
CALL (u) { MATCH (u)-[:SUBMITTED]->(d:Deliverable) DETACH DELETE d }
CALL (u) {
  MATCH (u)-[:REQUESTED]->(p:Project)-[:IN_PHASE]->(ph:Phase) WHERE ph.key IN ['SOLICITUD', 'CANCELADO']
  CALL (p) { MATCH (t:Ticket)-[:ABOUT]->(p) DETACH DELETE t }
  CALL (p) { MATCH (d:Deliverable)-[:FOR]->(p) DETACH DELETE d }
  CALL (p) { MATCH (m:Message)-[:IN]->(p) DETACH DELETE m }
  DETACH DELETE p
}
DETACH DELETE u
RETURN count(*) AS deleted`;

// Reemplaza el conjunto de habilidades de un desarrollador
export const SET_SKILLS = `
MATCH (u:Developer {id: $id})
OPTIONAL MATCH (u)-[old:HAS_SKILL]->(:Skill)
DELETE old
WITH DISTINCT u
UNWIND $skills AS sk
MATCH (s:Skill {name: sk.name})
MERGE (u)-[h:HAS_SKILL]->(s)
SET h.level = sk.level
RETURN count(h) AS total`;

export const LIST_SKILLS = `
MATCH (s:Skill)
OPTIONAL MATCH (s)-[:RELATED_TO]-(r:Skill)
OPTIONAL MATCH (d:Developer)-[:HAS_SKILL]->(s)
WITH s, collect(DISTINCT r.name) AS related, count(DISTINCT d) AS developers
RETURN s {.name, .category} AS skill, related, developers
ORDER BY skill.category, skill.name
LIMIT 200`;

export const UPSERT_SKILL = `
MERGE (s:Skill {name: $name})
SET s.category = $category
WITH s
OPTIONAL MATCH (r:Skill) WHERE r.name IN $related AND r <> s
FOREACH (_ IN CASE WHEN r IS NULL THEN [] ELSE [1] END | MERGE (s)-[:RELATED_TO]->(r))
RETURN DISTINCT s {.name, .category} AS skill`;

export const DELETE_SKILL = `
MATCH (s:Skill {name: $name})
DETACH DELETE s
RETURN count(*) AS deleted`;
