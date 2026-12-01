// Mensajes por proyecto, calificaciones de desarrolladores y lectura de proyecto para checkout.
// Modelo (los pagos viven ahora en PostgreSQL: devbridge.pagos):
//   (:User)-[:WROTE]->(:Message)-[:IN]->(:Project)
//   (:Client)-[:RATED {score, comment, at, projectId}]->(:Developer)

// ¿El usuario participa en el proyecto? (cliente dueño, desarrollador asignado o admin)
export const PARTICIPANTS = `
MATCH (c:Client)-[:REQUESTED]->(p:Project {id: $id})
OPTIONAL MATCH (d:Developer)-[:CLAIMED]->(p)
RETURN c.id AS clientId, d.id AS devId, p.title AS title`;

export const LIST_MESSAGES = `
MATCH (u:User)-[:WROTE]->(m:Message)-[:IN]->(:Project {id: $id})
RETURN m {.id, .text, .createdAt} AS message, u {.id, .name, .role} AS author
ORDER BY m.createdAt ASC
LIMIT 200`;

export const CREATE_MESSAGE = `
MATCH (u:User {id: $userId}), (p:Project {id: $id})
CREATE (u)-[:WROTE]->(m:Message {id: randomUUID(), text: $text, createdAt: datetime()})-[:IN]->(p)
RETURN m {.id, .text, .createdAt} AS message, u {.id, .name, .role} AS author`;

// Califica al desarrollador del proyecto (una vez por proyecto) y recalcula su promedio
export const RATE_DEVELOPER = `
MATCH (c:Client {id: $clientId})-[:REQUESTED]->(p:Project {id: $id})-[:IN_PHASE]->(:Phase {key: 'ENTREGADO'})
MATCH (d:Developer)-[:CLAIMED]->(p)
WHERE NOT EXISTS { (c)-[:RATED {projectId: $id}]->(d) }
CREATE (c)-[:RATED {score: $score, comment: $comment, at: datetime(), projectId: $id}]->(d)
WITH d
MATCH (:Client)-[r:RATED]->(d)
WITH d, avg(r.score) AS avgScore, count(r) AS total
SET d.rating = round(avgScore, 1), d.ratingCount = total
RETURN d.rating AS rating, total`;

export const PROJECT_RATING = `
MATCH (c:Client)-[r:RATED {projectId: $id}]->(:Developer)
RETURN r.score AS score, r.comment AS comment, r.at AS at`;

export const DEV_REVIEWS = `
MATCH (c:Client)-[r:RATED]->(d:Developer {id: $devId})
MATCH (p:Project {id: r.projectId})
RETURN r.score AS score, r.comment AS comment, r.at AS at, c.company AS company, p.title AS project
ORDER BY r.at DESC
LIMIT 20`;

export const CHECKOUT_PROJECT = `
MATCH (c:Client)-[:REQUESTED]->(p:Project {id: $id})-[:IN_PHASE]->(ph:Phase)
RETURN c.id AS clientId, p.budget AS amount, p.title AS title, p.paid AS paid, ph.key AS phase`;
