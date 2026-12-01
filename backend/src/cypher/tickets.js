// Consultas Cypher de tickets de soporte.
// Modelo: (:Client)-[:OPENED]->(:Ticket)-[:ABOUT]->(:Project), (:Ticket)-[:RAISED_IN]->(:Phase)

export const CREATE_TICKET = `
MATCH (c:Client {id: $clientId})-[:REQUESTED]->(p:Project {id: $projectId})-[:IN_PHASE]->(ph:Phase)
CREATE (t:Ticket {id: randomUUID(), title: $title, description: $description, severity: $severity,
                  status: 'ABIERTO', createdAt: datetime(), updatedAt: datetime()})
CREATE (c)-[:OPENED]->(t)-[:ABOUT]->(p)
CREATE (t)-[:RAISED_IN]->(ph)
RETURN t {.*} AS ticket`;

export const LIST_TICKETS = `
MATCH (c:Client)-[:OPENED]->(t:Ticket)-[:ABOUT]->(p:Project)
WHERE ($clientId IS NULL OR c.id = $clientId)
  AND ($projectId IS NULL OR p.id = $projectId)
MATCH (t)-[:RAISED_IN]->(ph:Phase)
OPTIONAL MATCH (d:Developer)-[:CLAIMED]->(p)
WITH t, p, ph, c, d
WHERE $devId IS NULL OR d.id = $devId
RETURN t {.*} AS ticket, p {.id, .title} AS project, ph {.key, .name} AS raisedIn,
       c.name AS client, d.name AS developer
ORDER BY t.createdAt DESC
LIMIT 200`;

export const TICKET_OWNERSHIP = `
MATCH (c:Client)-[:OPENED]->(t:Ticket {id: $id})-[:ABOUT]->(p:Project)
OPTIONAL MATCH (d:Developer)-[:CLAIMED]->(p)
RETURN c.id AS clientId, d.id AS devId, p.id AS projectId`;

export const UPDATE_TICKET = `
MATCH (t:Ticket {id: $id})
SET t.status = coalesce($status, t.status),
    t.title = coalesce($title, t.title),
    t.description = coalesce($description, t.description),
    t.severity = coalesce($severity, t.severity),
    t.updatedAt = datetime()
RETURN t {.*} AS ticket`;

export const DELETE_TICKET = `
MATCH (t:Ticket {id: $id})
DETACH DELETE t
RETURN count(*) AS deleted`;
