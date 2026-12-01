// Consultas SQL parametrizadas de auditoría (tabla append-only en PostgreSQL).

export const INSERT_AUDIT = `
INSERT INTO devbridge.auditoria (usuario_id, actor, accion, objetivo, detalle, ip)
VALUES (
  $1,
  COALESCE(
    NULLIF($2, ''),
    (SELECT nombre FROM devbridge.usuarios WHERE id = $1),
    'sistema'
  ),
  $3,
  $4,
  $5,
  $6
)
RETURNING id, usuario_id, actor, accion, objetivo, detalle, ip, creado_en`;

export const LIST_AUDIT = `
SELECT id, usuario_id, actor, accion, objetivo, detalle, ip, creado_en
FROM devbridge.auditoria
WHERE ($1::text IS NULL OR accion = $1)
ORDER BY creado_en DESC, id DESC
LIMIT 200`;
