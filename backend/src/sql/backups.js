// Consultas SQL parametrizadas de la bitácora de respaldos (devbridge.respaldos).

export const INSERT_BACKUP = `
INSERT INTO devbridge.respaldos (motor, destino, estado)
VALUES ($1::devbridge.motor_respaldo, $2, 'EN_CURSO')
RETURNING id, motor, archivo, tamano_bytes, sha256, destino, estado, error, iniciado_en, terminado_en`;

export const FINISH_BACKUP = `
UPDATE devbridge.respaldos
   SET archivo      = COALESCE($2, archivo),
       tamano_bytes = $3,
       sha256       = $4,
       destino      = COALESCE($5, destino),
       estado       = $6::devbridge.estado_respaldo,
       error        = $7,
       terminado_en = now()
 WHERE id = $1
RETURNING id, motor, archivo, tamano_bytes, sha256, destino, estado, error, iniciado_en, terminado_en`;

export const LIST_BACKUPS = `
SELECT id, motor, archivo, tamano_bytes, sha256, destino, estado, error, iniciado_en, terminado_en
FROM devbridge.respaldos
ORDER BY iniciado_en DESC
LIMIT 100`;
