// Notificaciones persistentes. Modelo: (:User)-[:HAS_NOTIFICATION]->(:Notification)

// Crea una notificación para cada destinatario (por id o por cualquiera de sus roles) y devuelve sus ids
export const CREATE_NOTIFICATIONS = `
MATCH (u:User)
WHERE (u.id IN $userIds OR any(r IN coalesce(u.roles, [u.role]) WHERE r IN $roles))
  AND ($exclude IS NULL OR u.id <> $exclude)
CREATE (u)-[:HAS_NOTIFICATION]->(:Notification {
  id: randomUUID(), type: $type, text: $text, link: $link, read: false, createdAt: datetime()
})
RETURN collect(u.id) AS recipients`;

export const LIST_NOTIFICATIONS = `
MATCH (:User {id: $userId})-[:HAS_NOTIFICATION]->(n:Notification)
RETURN n {.*} AS notification
ORDER BY n.createdAt DESC
LIMIT 30`;

export const UNREAD_COUNT = `
MATCH (:User {id: $userId})-[:HAS_NOTIFICATION]->(n:Notification {read: false})
RETURN count(n) AS unread`;

export const MARK_READ = `
MATCH (:User {id: $userId})-[:HAS_NOTIFICATION]->(n:Notification)
WHERE $id IS NULL OR n.id = $id
SET n.read = true
RETURN count(n) AS updated`;

// Conserva solo las 100 más recientes por usuario
export const TRIM = `
MATCH (u:User)-[:HAS_NOTIFICATION]->(n:Notification)
WITH u, n ORDER BY n.createdAt DESC
WITH u, collect(n)[100..] AS old
UNWIND old AS o
DETACH DELETE o`;
