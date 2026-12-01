// Consultas SQL parametrizadas ($1, $2, ...) de usuarios espejo, proyectos financieros y pagos.

export const UPSERT_USER = `
INSERT INTO devbridge.usuarios (id, email, nombre, rol)
VALUES ($1, LOWER($2), $3, $4::devbridge.rol_usuario)
ON CONFLICT (id) DO UPDATE
  SET email  = EXCLUDED.email,
      nombre = EXCLUDED.nombre,
      rol    = EXCLUDED.rol
RETURNING id, email, nombre, rol, creado_en`;

export const DELETE_USER = `
DELETE FROM devbridge.usuarios
WHERE id = $1
  AND NOT EXISTS (SELECT 1 FROM devbridge.proyectos_fin WHERE cliente_id = $1 OR desarrollador_id = $1)
  AND NOT EXISTS (SELECT 1 FROM devbridge.pagos WHERE cliente_id = $1)
  AND NOT EXISTS (SELECT 1 FROM devbridge.retiros WHERE desarrollador_id = $1 OR resuelto_por = $1)
  AND NOT EXISTS (SELECT 1 FROM devbridge.movimientos WHERE desarrollador_id = $1)
  AND NOT EXISTS (SELECT 1 FROM devbridge.billeteras WHERE desarrollador_id = $1)`;

export const UPSERT_PROJECT_FIN = `
INSERT INTO devbridge.proyectos_fin (
  proyecto_id, cliente_id, desarrollador_id, titulo, presupuesto, comision_pct, pago_neto
)
VALUES ($1, $2, $3, $4, $5, $6, ROUND($5::numeric * (1 - $6::numeric), 2))
ON CONFLICT (proyecto_id) DO UPDATE
  SET titulo         = EXCLUDED.titulo,
      presupuesto    = EXCLUDED.presupuesto,
      comision_pct   = EXCLUDED.comision_pct,
      pago_neto      = EXCLUDED.pago_neto,
      desarrollador_id = COALESCE(EXCLUDED.desarrollador_id, devbridge.proyectos_fin.desarrollador_id),
      version        = devbridge.proyectos_fin.version + 1,
      actualizado_en = now()
RETURNING *`;

export const ASSIGN_PROJECT_DEV = `
UPDATE devbridge.proyectos_fin
SET desarrollador_id = $2,
    version          = version + 1,
    actualizado_en   = now()
WHERE proyecto_id = $1
RETURNING *`;

export const GET_PROJECT_FIN = `
SELECT proyecto_id, cliente_id, desarrollador_id, titulo, presupuesto, comision_pct,
       pago_neto, estado_pago, liquidado, version, actualizado_en
FROM devbridge.proyectos_fin
WHERE proyecto_id = $1`;

export const CREATE_PAYMENT = `
INSERT INTO devbridge.pagos (proyecto_id, cliente_id, proveedor, session_id, monto, moneda, estado)
VALUES ($1, $2, $3::devbridge.proveedor_pago, $4, $5, COALESCE($6, 'MXN'), 'PENDIENTE')
ON CONFLICT (session_id) DO NOTHING
RETURNING id, proyecto_id, cliente_id, proveedor, session_id, monto, moneda, estado, creado_en, pagado_en`;

export const CONFIRM_PAYMENT = `
WITH pago_upd AS (
  UPDATE devbridge.pagos
     SET estado    = 'PAGADO',
         pagado_en = now()
   WHERE session_id = $1
     AND estado = 'PENDIENTE'
  RETURNING id, proyecto_id, cliente_id, monto, pagado_en
)
UPDATE devbridge.proyectos_fin pf
   SET estado_pago    = 'PAGADO',
       version        = pf.version + 1,
       actualizado_en = now()
  FROM pago_upd pu
 WHERE pf.proyecto_id = pu.proyecto_id
RETURNING
  pu.id          AS pago_id,
  pf.proyecto_id AS proyecto_id,
  pf.cliente_id  AS cliente_id,
  pf.titulo      AS titulo,
  pf.liquidado   AS liquidado,
  pu.pagado_en   AS pagado_en`;

export const REFUND_PAYMENT = `
SELECT id, proyecto_id, cliente_id, proveedor, session_id, monto,
       TRIM(moneda) AS moneda, estado, creado_en, pagado_en
FROM devbridge.fn_reembolsar_pago($1, $2)`;

export const LIST_PROJECT_PAYMENTS = `
SELECT id, proyecto_id, proveedor, session_id, monto, moneda, estado, creado_en, pagado_en
FROM devbridge.pagos
WHERE proyecto_id = $1
ORDER BY creado_en DESC
LIMIT 50`;

export const LIST_ALL_PAYMENTS = `
SELECT
  p.id,
  p.proyecto_id,
  pf.titulo AS proyecto_titulo,
  u.nombre  AS cliente_nombre,
  p.monto,
  TRIM(p.moneda) AS moneda,
  p.estado,
  p.proveedor,
  p.creado_en,
  p.pagado_en
FROM devbridge.pagos p
JOIN devbridge.proyectos_fin pf ON pf.proyecto_id = p.proyecto_id
JOIN devbridge.usuarios u       ON u.id = p.cliente_id
WHERE ($1::devbridge.estado_pago IS NULL OR p.estado = $1::devbridge.estado_pago)
ORDER BY p.creado_en DESC
LIMIT 200`;

export const GET_FINANCE_SUMMARY = `
SELECT ingresos, comisiones, pagos_pendientes, saldo_billeteras, retiros_pendientes
FROM devbridge.v_resumen_financiero`;

export const LIQUIDATE_PROJECT = `
SELECT liquidado, pago_neto, saldo_resultante
FROM devbridge.fn_liquidar_proyecto($1)`;
