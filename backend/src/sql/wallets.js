// Consultas SQL parametrizadas ($1, $2, ...) de billeteras, movimientos y retiros.

export const ENSURE_WALLET = `
INSERT INTO devbridge.billeteras (desarrollador_id, saldo)
VALUES ($1, 0.00)
ON CONFLICT (desarrollador_id) DO NOTHING`;

export const LIST_WALLETS = `
SELECT
  b.desarrollador_id,
  u.nombre,
  u.email,
  b.saldo,
  b.actualizado_en
FROM devbridge.billeteras b
JOIN devbridge.usuarios u ON u.id = b.desarrollador_id
ORDER BY b.saldo DESC, u.nombre ASC
LIMIT 200`;

export const GET_WALLET_BY_DEV = `
SELECT desarrollador_id, saldo, version, actualizado_en
FROM devbridge.billeteras
WHERE desarrollador_id = $1`;

export const LOCK_WALLET_FOR_UPDATE = `
SELECT desarrollador_id, saldo, version, actualizado_en
FROM devbridge.billeteras
WHERE desarrollador_id = $1
FOR UPDATE`;

export const SUM_PENDING_WITHDRAWALS = `
SELECT COALESCE(SUM(monto), 0.00)::numeric(12,2) AS pendiente
FROM devbridge.retiros
WHERE desarrollador_id = $1
  AND estado = 'SOLICITADO'`;

export const LIST_MOVEMENTS_BY_DEV = `
SELECT m.id, m.tipo, m.monto, m.saldo_resultante, m.proyecto_id, pf.titulo AS proyecto_titulo, m.retiro_id, m.creado_en
FROM devbridge.movimientos m
LEFT JOIN devbridge.proyectos_fin pf ON pf.proyecto_id = m.proyecto_id
WHERE m.desarrollador_id = $1
ORDER BY m.creado_en DESC, m.id DESC
LIMIT 100`;

export const LIST_WITHDRAWALS_BY_DEV = `
SELECT id, monto, estado, nota, solicitado_en, resuelto_en
FROM devbridge.retiros
WHERE desarrollador_id = $1
ORDER BY solicitado_en DESC
LIMIT 100`;

export const LIST_ALL_WITHDRAWALS = `
SELECT
  r.id,
  r.desarrollador_id,
  u.nombre,
  r.monto,
  r.estado,
  r.nota,
  r.solicitado_en,
  r.resuelto_en,
  COALESCE(adm.nombre, r.resuelto_por::text) AS resuelto_por
FROM devbridge.retiros r
JOIN devbridge.usuarios u ON u.id = r.desarrollador_id
LEFT JOIN devbridge.usuarios adm ON adm.id = r.resuelto_por
WHERE ($1::devbridge.estado_retiro IS NULL OR r.estado = $1::devbridge.estado_retiro)
ORDER BY
  CASE WHEN r.estado = 'SOLICITADO' THEN 0 ELSE 1 END,
  r.solicitado_en DESC
LIMIT 200`;

export const CREATE_WITHDRAWAL = `
INSERT INTO devbridge.retiros (desarrollador_id, monto, estado)
VALUES ($1, $2, 'SOLICITADO')
RETURNING id, desarrollador_id, monto, estado, nota, solicitado_en, resuelto_en, resuelto_por`;

export const RESOLVE_WITHDRAWAL = `
SELECT id, desarrollador_id, monto, estado, nota, solicitado_en, resuelto_en, resuelto_por
FROM devbridge.fn_resolver_retiro($1, $2, $3, $4)`;
