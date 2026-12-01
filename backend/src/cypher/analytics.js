// Consultas especializadas de grafo: recorridos (traversals), caminos y vecindades.
// Aquí es donde el modelo de grafo le gana al relacional: cada consulta recorre
// relaciones directamente en lugar de encadenar JOINs sobre tablas intermedias.
import { badRequest } from '../utils/errors.js';

// 1) Matchmaking: desarrolladores aprobados que cubren las habilidades que pide un proyecto
//    (intersección de vecindades Project->Skill<-Developer con nivel mínimo).
export const MATCH_DEVELOPERS = `
MATCH (p:Project {id: $id})
OPTIONAL MATCH (p)-[rq:REQUIRES]->(s:Skill)
WITH p, collect(CASE WHEN s IS NULL THEN null ELSE {skill: s, min: rq.minLevel} END) AS reqs
MATCH (d:Developer)
WHERE coalesce(d.status, 'APPROVED') = 'APPROVED'
WITH d, reqs, [r IN reqs WHERE EXISTS {
       (d)-[h:HAS_SKILL]->(x:Skill) WHERE x = r.skill AND h.level >= r.min }] AS met
WITH d, reqs, met, CASE WHEN size(reqs) = 0 THEN 1.0 ELSE toFloat(size(met)) / size(reqs) END AS coverage
WHERE coverage > 0
OPTIONAL MATCH (d)-[:CLAIMED]->(active:Project)-[:IN_PHASE]->(ph:Phase)
  WHERE ph.key IN ['DESARROLLO', 'QA']
WITH d, reqs, met, coverage, count(active) AS workload
RETURN d {.id, .name, .rating, .available} AS developer,
       round(coverage * 100) AS coverage,
       [m IN met | m.skill.name] AS matched,
       [r IN reqs WHERE NOT r IN met | r.skill.name] AS missing,
       workload
ORDER BY coverage DESC, workload ASC, developer.rating DESC
LIMIT 10`;

// 2) Bolsa de trabajo personalizada: proyectos publicados ordenados por qué tanto
//    encajan con las habilidades del desarrollador.
export const RECOMMENDED_BOUNTIES = `
MATCH (d:Developer {id: $devId})
WHERE coalesce(d.status, 'APPROVED') = 'APPROVED'
MATCH (p:Project)-[:IN_PHASE]->(:Phase {key: 'PUBLICADO'})
WHERE NOT EXISTS { (:Developer)-[:CLAIMED]->(p) }
OPTIONAL MATCH (p)-[rq:REQUIRES]->(s:Skill)
WITH d, p, collect(CASE WHEN s IS NULL THEN null ELSE {skill: s, min: rq.minLevel} END) AS reqs
WITH d, p, reqs, [r IN reqs WHERE EXISTS {
       (d)-[h:HAS_SKILL]->(x:Skill) WHERE x = r.skill AND h.level >= r.min }] AS met
RETURN p {.id, .title, .description, .netPay, .deadline, .category} AS project,
       CASE WHEN size(reqs) = 0 THEN 100 ELSE round(100.0 * size(met) / size(reqs)) END AS coverage,
       [r IN reqs | r.skill.name] AS skills,
       [r IN reqs WHERE NOT r IN met | r.skill.name] AS missing
ORDER BY coverage DESC, project.netPay DESC
LIMIT 50`;

// 3) Filtrado colaborativo: "desarrolladores con habilidades parecidas a las tuyas
//    trabajaron con estas tecnologías; estos proyectos abiertos las piden".
export const COLLABORATIVE = `
MATCH (me:Developer {id: $devId})-[:HAS_SKILL]->(s:Skill)<-[:HAS_SKILL]-(peer:Developer)
WHERE peer <> me AND coalesce(me.status, 'APPROVED') = 'APPROVED'
WITH me, peer, count(s) AS shared
WHERE shared >= 2
MATCH (peer)-[:CLAIMED]->(:Project)-[:REQUIRES]->(sk:Skill)
WITH me, collect(DISTINCT sk) AS peerSkills, collect(DISTINCT peer.name) AS peers
MATCH (open:Project)-[:IN_PHASE]->(:Phase {key: 'PUBLICADO'})
WHERE NOT EXISTS { (:Developer)-[:CLAIMED]->(open) }
MATCH (open)-[:REQUIRES]->(k:Skill) WHERE k IN peerSkills
WITH open, peers, collect(DISTINCT k.name) AS viaSkills
RETURN open {.id, .title, .netPay} AS project, viaSkills, peers, size(viaSkills) AS score
ORDER BY score DESC, project.netPay DESC
LIMIT 5`;

// 4) Brecha de habilidades + camino de aprendizaje: qué habilidad que no tienes
//    desbloquea más dinero en la bolsa y cuál es el camino más corto (shortestPath
//    sobre :RELATED_TO) desde algo que ya sabes.
export const SKILL_GAP = `
MATCH (d:Developer {id: $devId})
WHERE coalesce(d.status, 'APPROVED') = 'APPROVED'
MATCH (p:Project)-[:IN_PHASE]->(:Phase {key: 'PUBLICADO'})
MATCH (p)-[:REQUIRES]->(miss:Skill)
WHERE NOT EXISTS { (d)-[:HAS_SKILL]->(miss) }
WITH d, miss, count(DISTINCT p) AS projects, sum(p.netPay) AS value
OPTIONAL MATCH (d)-[:HAS_SKILL]->(known:Skill)
OPTIONAL MATCH path = shortestPath((known)-[:RELATED_TO*..4]-(miss))
WITH miss, projects, value, path
ORDER BY length(path) ASC
WITH miss, projects, value, collect(path)[0] AS best
RETURN miss.name AS skill, projects, value,
       CASE WHEN best IS NULL THEN null ELSE length(best) END AS distance,
       CASE WHEN best IS NULL THEN [] ELSE [n IN nodes(best) | n.name] END AS learningPath
ORDER BY value DESC
LIMIT 5`;

// 5) Camino restante del flujo: recorre (:Phase)-[:NEXT*]->(:Phase) desde la fase actual.
export const WORKFLOW_PATH = `
MATCH (p:Project {id: $id})-[:IN_PHASE]->(cur:Phase)
OPTIONAL MATCH path = (cur)-[:NEXT*0..6]->(:Phase {key: 'ENTREGADO'})
RETURN cur.key AS current,
       CASE WHEN path IS NULL THEN [] ELSE [n IN nodes(path) | n {.key, .name}] END AS remaining`;

// 6) Trazabilidad de un ticket: Ticket -> Fase donde surgió -> Proyecto -> Desarrollador -> Entregables
export const TICKET_TRACE = `
MATCH (c:Client)-[:OPENED]->(t:Ticket {id: $id})-[:ABOUT]->(p:Project)
MATCH (t)-[:RAISED_IN]->(ph:Phase)
OPTIONAL MATCH (d:Developer)-[:CLAIMED]->(p)
OPTIONAL MATCH (d)-[:SUBMITTED]->(dl:Deliverable)-[:FOR]->(p)
RETURN t {.*} AS ticket, ph {.key, .name} AS raisedIn, p {.id, .title} AS project,
       c {.id, .name} AS client,
       CASE WHEN d IS NULL THEN null ELSE d {.id, .name} END AS developer,
       collect(dl {.url, .status, .createdAt}) AS deliverables`;

// 7) Cuellos de botella: proyectos y tickets abiertos por fase, y días promedio en la fase
export const BOTTLENECKS = `
MATCH (ph:Phase)
OPTIONAL MATCH (p:Project)-[ip:IN_PHASE]->(ph)
WITH ph, count(p) AS projects, avg(duration.inDays(ip.since, datetime()).days) AS avgDays
OPTIONAL MATCH (t:Ticket)-[:RAISED_IN]->(ph) WHERE t.status <> 'RESUELTO'
RETURN ph {.key, .name, .order} AS phase, projects, round(coalesce(avgDays, 0), 1) AS avgDays, count(t) AS openTickets
ORDER BY phase.order`;

// 8) Rentabilidad: recorrido sobre proyectos entregados y sus tickets
export const PROFITABILITY = `
OPTIONAL MATCH (p:Project)-[:IN_PHASE]->(ph:Phase)
WITH p, ph
OPTIONAL MATCH (t:Ticket)-[:ABOUT]->(p)
WITH p, ph, count(t) AS tickets
RETURN
  sum(CASE WHEN ph.key = 'ENTREGADO' THEN 1 ELSE 0 END) AS delivered,
  sum(CASE WHEN ph.key = 'ENTREGADO' THEN p.budget ELSE 0 END) AS revenue,
  sum(CASE WHEN ph.key = 'ENTREGADO' THEN p.budget - p.netPay ELSE 0 END) AS commission,
  sum(CASE WHEN ph.key = 'ENTREGADO' AND tickets < 2 THEN p.budget - p.netPay ELSE 0 END) AS cleanCommission,
  sum(CASE WHEN ph.key IN ['PUBLICADO', 'DESARROLLO', 'QA'] THEN p.budget - coalesce(p.netPay, p.budget) ELSE 0 END) AS pipelineCommission,
  sum(CASE WHEN ph.key = 'ENTREGADO' AND p.paid THEN p.budget ELSE 0 END) AS collected`;

// 9) Top desarrolladores por ganancias (vecindad Developer-CLAIMED->Project entregado)
export const TOP_DEVELOPERS = `
MATCH (d:Developer)
WHERE coalesce(d.status, 'APPROVED') = 'APPROVED'
OPTIONAL MATCH (d)-[:CLAIMED]->(p:Project)-[:IN_PHASE]->(:Phase {key: 'ENTREGADO'})
RETURN d {.id, .name, .rating} AS developer, count(p) AS delivered, coalesce(sum(p.netPay), 0) AS earned
ORDER BY earned DESC, developer.rating DESC
LIMIT 5`;

// 10) Camino más corto entre dos usuarios cualquiera del ecosistema
//     (a través de proyectos, habilidades y clientes compartidos).
export const CONNECTION_PATH = `
MATCH (a:User {id: $from}), (b:User {id: $to})
MATCH path = shortestPath((a)-[:CLAIMED|REQUESTED|HAS_SKILL|RELATED_TO*..8]-(b))
RETURN path`;

// Vecindad (ego-network) de un nodo para el visor del grafo. La profundidad se
// valida estrictamente como entero en 1..3 porque Cypher no permite parametrizar cotas de longitud variable.
export const neighborhood = (depth) => {
  const d = Number(depth);
  if (!Number.isInteger(d) || d < 1 || d > 3) {
    throw badRequest('La profundidad debe ser 1, 2 o 3');
  }
  return `
MATCH (n) WHERE n.id = $id OR (n:Skill AND n.name = $id) OR (n:Phase AND n.key = $id)
MATCH path = (n)-[:REQUESTED|CLAIMED|REQUIRES|HAS_SKILL|IN_PHASE|OPENED|ABOUT|SUBMITTED|FOR|RELATED_TO|APPROVED*1..${d}]-(m)
RETURN path
LIMIT 400`;
};

export const OVERVIEW = `
MATCH (n)-[r:REQUESTED|CLAIMED|REQUIRES|HAS_SKILL|IN_PHASE|RELATED_TO|NEXT|OPENED|ABOUT]->(m)
WHERE (n:User OR n:Project OR n:Skill OR n:Phase OR n:Ticket) AND (m:User OR m:Project OR m:Skill OR m:Phase OR m:Ticket)
RETURN n, r, m
LIMIT 800`;

export const PUBLIC_STATS = `
CALL () { MATCH (d:Developer) WHERE coalesce(d.status, 'APPROVED') = 'APPROVED' RETURN count(d) AS developers }
CALL () { MATCH (p:Project)-[:IN_PHASE]->(:Phase {key: 'ENTREGADO'}) RETURN count(p) AS delivered }
CALL () { MATCH (s:Skill) RETURN count(s) AS skills }
CALL () { MATCH (p:Project)-[:IN_PHASE]->(:Phase {key: 'PUBLICADO'}) RETURN count(p) AS openBounties }
RETURN developers, delivered, skills, openBounties`;
