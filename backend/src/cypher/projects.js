// Consultas Cypher de proyectos, flujo de fases, reclamos (bounties) y entregables.
// Modelo:
//   (:Client)-[:REQUESTED {at}]->(:Project {version})-[:REQUIRES {minLevel}]->(:Skill)
//   (:Project)-[:IN_PHASE {since}]->(:Phase)           fase actual (exactamente una)
//   (:Project)-[:PASSED_THROUGH {at, by, note}]->(:Phase) historial (línea de tiempo)
//   (:Phase)-[:NEXT|REWORK|CANCEL]->(:Phase)           máquina de estados como grafo
//   (:Admin)-[:APPROVED {at, commissionRate}]->(:Project)
//   (:Developer)-[:CLAIMED {at, assignedBy}]->(:Project)
//   (:Developer)-[:SUBMITTED]->(:Deliverable)-[:FOR]->(:Project)

// Proyección común de un proyecto con su cliente, fase, desarrollador y habilidades
const PROJECT_PROJECTION = `
MATCH (c:Client)-[:REQUESTED]->(p)
MATCH (p)-[ip:IN_PHASE]->(ph:Phase)
OPTIONAL MATCH (d:Developer)-[cl:CLAIMED]->(p)
OPTIONAL MATCH (p)-[rq:REQUIRES]->(s:Skill)
WITH p, c, ip, ph, d, cl, collect(CASE WHEN s IS NULL THEN null ELSE {name: s.name, minLevel: rq.minLevel} END) AS skills
OPTIONAL MATCH (t:Ticket)-[:ABOUT]->(p) WHERE t.status <> 'RESUELTO'
WITH p, c, ip, ph, d, cl, skills, count(t) AS openTickets
RETURN p {.*, version: coalesce(p.version, 1)} AS project,
       c {.id, .name, .company, .email} AS client,
       ph {.key, .name, .order} AS phase, ip.since AS phaseSince,
       CASE WHEN d IS NULL THEN null ELSE d {.id, .name, .email, .rating} END AS developer,
       cl.at AS claimedAt, skills, openTickets`;

export const CREATE_PROJECT = `
MATCH (c:Client {id: $clientId})
MATCH (ph:Phase {key: 'SOLICITUD'})
CREATE (p:Project {
  id: randomUUID(), title: $title, description: $description, category: $category,
  budget: toFloat($budget), deadline: date($deadline), paid: false, version: 1,
  createdAt: datetime(), updatedAt: datetime()
})
CREATE (c)-[:REQUESTED {at: datetime()}]->(p)
CREATE (p)-[:IN_PHASE {since: datetime()}]->(ph)
CREATE (p)-[:PASSED_THROUGH {at: datetime(), by: $clientId, note: 'Solicitud creada por el cliente'}]->(ph)
WITH p
UNWIND (CASE WHEN size($skills) = 0 THEN [null] ELSE $skills END) AS sk
OPTIONAL MATCH (s:Skill {name: sk.name})
FOREACH (_ IN CASE WHEN s IS NULL THEN [] ELSE [1] END |
  MERGE (p)-[r:REQUIRES]->(s) SET r.minLevel = coalesce(sk.minLevel, 1))
RETURN DISTINCT p.id AS id`;

export const GET_PROJECT = `
MATCH (p:Project {id: $id})
${PROJECT_PROJECTION}`;

export const LIST_PROJECTS = `
MATCH (p:Project)
WHERE ($clientId IS NULL OR EXISTS { (:Client {id: $clientId})-[:REQUESTED]->(p) })
  AND ($devId IS NULL OR EXISTS { (:Developer {id: $devId})-[:CLAIMED]->(p) })
  AND ($phase IS NULL OR EXISTS { (p)-[:IN_PHASE]->(:Phase {key: $phase}) })
${PROJECT_PROJECTION}
ORDER BY project.updatedAt DESC
LIMIT 200`;

export const TIMELINE = `
MATCH (p:Project {id: $id})-[r:PASSED_THROUGH]->(ph:Phase)
OPTIONAL MATCH (who:User {id: r.by})
RETURN ph.key AS phase, ph.name AS phaseName, r.at AS at, r.note AS note, who.name AS by
ORDER BY r.at
LIMIT 100`;

// Actualización con bloqueo optimista opcional (p.version)
export const UPDATE_PROJECT = `
MATCH (p:Project {id: $id})
SET p.lockedAt = datetime() // toma el candado de escritura ANTES de comparar la versión
WITH p
WHERE $version IS NULL OR coalesce(p.version, 1) = $version
SET p.title = coalesce($title, p.title),
    p.description = coalesce($description, p.description),
    p.category = coalesce($category, p.category),
    p.budget = coalesce(toFloat($budget), p.budget),
    p.deadline = coalesce(date($deadline), p.deadline),
    p.netPay = CASE WHEN p.commissionRate IS NULL THEN p.netPay
                    ELSE round(coalesce(toFloat($budget), p.budget) * (1 - p.commissionRate), 2) END,
    p.version = coalesce(p.version, 1) + 1,
    p.updatedAt = datetime()
RETURN p.id AS id, p.version AS version`;

// Reemplaza las habilidades requeridas de un proyecto
export const REPLACE_PROJECT_SKILLS = `
MATCH (p:Project {id: $id})
OPTIONAL MATCH (p)-[old:REQUIRES]->(:Skill)
DELETE old
WITH DISTINCT p
UNWIND $skills AS sk
MATCH (s:Skill {name: sk.name})
MERGE (p)-[r:REQUIRES]->(s)
SET r.minLevel = coalesce(sk.minLevel, 1)
RETURN count(r) AS total`;

// Cada tipo de nodo dependiente se borra en su propia subconsulta (evita el producto cartesiano)
export const DELETE_PROJECT = `
MATCH (p:Project {id: $id})
CALL (p) { MATCH (t:Ticket)-[:ABOUT]->(p) DETACH DELETE t }
CALL (p) { MATCH (d:Deliverable)-[:FOR]->(p) DETACH DELETE d }
CALL (p) { MATCH (m:Message)-[:IN]->(p) DETACH DELETE m }
DETACH DELETE p
RETURN count(*) AS deleted`;

// ¿La transición es válida según el grafo de fases? (consulta de vecindad sobre :Phase)
export const CHECK_TRANSITION = `
MATCH (p:Project {id: $id})-[:IN_PHASE]->(from:Phase)
MATCH (to:Phase {key: $to})
RETURN from.key AS from, coalesce(p.version, 1) AS version, EXISTS { (from)-[:NEXT|REWORK|CANCEL]->(to) } AS allowed`;

export const MOVE_PHASE = `
MATCH (p:Project {id: $id})
SET p.lockedAt = datetime() // toma el candado de escritura ANTES de comparar la versión
WITH p
MATCH (p)-[cur:IN_PHASE]->(from:Phase)
MATCH (to:Phase {key: $to})
WHERE EXISTS { (from)-[:NEXT|REWORK|CANCEL]->(to) }
  AND ($version IS NULL OR coalesce(p.version, 1) = $version)
DELETE cur
CREATE (p)-[:IN_PHASE {since: datetime()}]->(to)
CREATE (p)-[:PASSED_THROUGH {at: datetime(), by: $by, note: $note}]->(to)
SET p.version = coalesce(p.version, 1) + 1,
    p.updatedAt = datetime()
RETURN from.key AS from, to.key AS to, p.version AS version`;

export const APPROVE_PROJECT = `
MATCH (a:Admin {id: $adminId})
MATCH (p:Project {id: $id})
SET p.lockedAt = datetime() // toma el candado de escritura ANTES de comparar la versión
WITH a, p
MATCH (c:Client)-[:REQUESTED]->(p)-[:IN_PHASE]->(:Phase {key: 'SOLICITUD'})
WHERE $version IS NULL OR coalesce(p.version, 1) = $version
SET p.commissionRate = toFloat($commissionRate),
    p.netPay = round(p.budget * (1 - toFloat($commissionRate)), 2),
    p.specs = coalesce($specs, p.specs),
    p.updatedAt = datetime()
MERGE (a)-[ap:APPROVED]->(p)
SET ap.at = datetime(), ap.commissionRate = toFloat($commissionRate)
RETURN p.id AS id, p.title AS title, p.budget AS budget, p.netPay AS netPay,
       c.id AS clientId, c.name AS clientName, c.email AS clientEmail`;

// Reclamo atómico del bounty: el SET toma el candado de escritura del nodo antes de
// verificar que siga libre y que el programador esté aprobado (status APPROVED).
export const CLAIM_PROJECT = `
MATCH (p:Project {id: $id})
SET p.updatedAt = datetime()
WITH p
WHERE EXISTS { (p)-[:IN_PHASE]->(:Phase {key: 'PUBLICADO'}) }
  AND NOT EXISTS { (:Developer)-[:CLAIMED]->(p) }
MATCH (d:Developer {id: $devId})
WHERE coalesce(d.status, 'APPROVED') = 'APPROVED'
CREATE (d)-[:CLAIMED {at: datetime(), assignedBy: $assignedBy}]->(p)
RETURN p.id AS id, d.id AS devId, d.name AS devName, d.email AS devEmail`;

// Proyectos activos (en desarrollo o QA) de un desarrollador: bloquea el nodo, devuelve su status y cuenta para el límite anti-acaparamiento
export const ACTIVE_CLAIMS = `
MATCH (d:Developer {id: $devId})
SET d.lastClaimAt = datetime()
WITH d
OPTIONAL MATCH (d)-[:CLAIMED]->(p:Project)-[:IN_PHASE]->(ph:Phase)
WHERE ph.key IN ['DESARROLLO', 'QA']
RETURN d.id AS devId, coalesce(d.status, 'APPROVED') AS status, count(p) AS active`;

export const CREATE_DELIVERABLE = `
MATCH (d:Developer {id: $devId})-[:CLAIMED]->(p:Project {id: $projectId})-[:IN_PHASE]->(:Phase {key: 'DESARROLLO'})
WHERE coalesce(d.status, 'APPROVED') = 'APPROVED'
CREATE (dl:Deliverable {id: randomUUID(), url: $url, notes: $notes, status: 'PENDIENTE', createdAt: datetime()})
CREATE (d)-[:SUBMITTED]->(dl)-[:FOR]->(p)
RETURN dl {.*} AS deliverable`;

export const LIST_DELIVERABLES = `
MATCH (d:Developer)-[:SUBMITTED]->(dl:Deliverable)-[:FOR]->(p:Project {id: $projectId})
RETURN dl {.*} AS deliverable, d.name AS developer
ORDER BY dl.createdAt DESC
LIMIT 100`;

export const PENDING_DELIVERABLES = `
MATCH (d:Developer)-[:SUBMITTED]->(dl:Deliverable {status: 'PENDIENTE'})-[:FOR]->(p:Project)
RETURN dl {.*} AS deliverable, d {.id, .name} AS developer, p {.id, .title, .netPay, version: coalesce(p.version, 1)} AS project
ORDER BY dl.createdAt
LIMIT 100`;

export const REVIEW_DELIVERABLE = `
MATCH (dl:Deliverable {id: $id})-[:FOR]->(p:Project)
SET p.lockedAt = datetime() // candado antes de validar estado y versión
WITH dl, p
MATCH (p)-[:IN_PHASE]->(:Phase {key: 'QA'})
WHERE dl.status = 'PENDIENTE'
  AND ($version IS NULL OR coalesce(p.version, 1) = $version)
SET dl.status = $status, dl.feedback = $feedback, dl.reviewedAt = datetime()
RETURN dl {.*} AS deliverable, p.id AS projectId, coalesce(p.paid, false) AS paid`;

export const MARK_PROJECT_PAID = `
MATCH (c:Client)-[:REQUESTED]->(p:Project {id: $id})-[:IN_PHASE]->(ph:Phase)
SET p.paid = true,
    p.paidAt = coalesce(p.paidAt, datetime()),
    p.version = coalesce(p.version, 1) + 1,
    p.updatedAt = datetime()
RETURN p.id AS projectId, p.title AS title, c.id AS clientId, ph.key AS phase`;

export const MARK_PROJECT_UNPAID = `
MATCH (c:Client)-[:REQUESTED]->(p:Project {id: $id})-[:IN_PHASE]->(ph:Phase)
SET p.paid = false,
    p.paidAt = null,
    p.version = coalesce(p.version, 1) + 1,
    p.updatedAt = datetime()
RETURN p.id AS projectId, p.title AS title, c.id AS clientId, ph.key AS phase`;

export const PROJECT_PARTIES = `
MATCH (c:Client)-[:REQUESTED]->(p:Project {id: $id})
OPTIONAL MATCH (d:Developer)-[:CLAIMED]->(p)
RETURN c.id AS clientId, d.id AS devId, p.title AS title`;
