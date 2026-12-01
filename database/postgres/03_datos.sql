-- ============================================================================
-- DevBridge Studios — Datos iniciales mínimos en PostgreSQL
-- ============================================================================
-- Los UUID coinciden exactamente con los generados por backend/scripts/seed.js
-- para mantener coherencia entre Neo4j y PostgreSQL.
-- Script idempotente (usa ON CONFLICT DO NOTHING).
--
-- Ejecutar como propietario/administrador:
--   psql "$PG_ADMIN_URL" -v ON_ERROR_STOP=1 -f database/postgres/03_datos.sql
-- ============================================================================

SET search_path TO devbridge, public;

-- 1. Usuarios espejo (idénticos a los de seed.js en Neo4j)
INSERT INTO devbridge.usuarios (id, email, nombre, rol, creado_en) VALUES
  ('10000000-0000-4000-8000-000000000001', 'admin@devbridge.mx',               'Angel Dzul',        'ADMIN',     now() - interval '60 days'),
  ('10000000-0000-4000-8000-000000000002', 'mariana@cafeteriaelparque.mx',     'Mariana López',     'CLIENT',    now() - interval '60 days'),
  ('10000000-0000-4000-8000-000000000003', 'roberto@logisticamaya.mx',         'Roberto Canul',     'CLIENT',    now() - interval '60 days'),
  ('10000000-0000-4000-8000-000000000004', 'fernanda@clinicadentalsonrie.mx',  'Fernanda Pech',     'CLIENT',    now() - interval '60 days'),
  ('10000000-0000-4000-8000-000000000005', 'jorge@inmobiliariayuc.mx',         'Jorge Herrera',     'CLIENT',    now() - interval '60 days'),
  ('10000000-0000-4000-8000-000000000006', 'luis@devbridge.mx',                'Luis Chan',         'DEVELOPER', now() - interval '60 days'),
  ('10000000-0000-4000-8000-000000000007', 'sofia@devbridge.mx',               'Sofía Euán',        'DEVELOPER', now() - interval '60 days'),
  ('10000000-0000-4000-8000-000000000008', 'diego@devbridge.mx',               'Diego May',         'DEVELOPER', now() - interval '60 days'),
  ('10000000-0000-4000-8000-000000000009', 'valeria@devbridge.mx',             'Valeria Ku',        'DEVELOPER', now() - interval '60 days'),
  ('10000000-0000-4000-8000-000000000010', 'andres@devbridge.mx',              'Andrés Poot',       'DEVELOPER', now() - interval '60 days'),
  ('10000000-0000-4000-8000-000000000011', 'camila@devbridge.mx',              'Camila Uc',         'DEVELOPER', now() - interval '60 days'),
  ('10000000-0000-4000-8000-000000000012', 'prueba@devbridge.mx',              'Usuario de Prueba', 'CLIENT',    now() - interval '60 days')
ON CONFLICT (id) DO NOTHING;

-- 2. Billeteras iniciales para los desarrolladores
INSERT INTO devbridge.billeteras (desarrollador_id, saldo) VALUES
  ('10000000-0000-4000-8000-000000000006', 0.00),
  ('10000000-0000-4000-8000-000000000007', 0.00),
  ('10000000-0000-4000-8000-000000000008', 0.00),
  ('10000000-0000-4000-8000-000000000009', 0.00),
  ('10000000-0000-4000-8000-000000000010', 0.00),
  ('10000000-0000-4000-8000-000000000011', 0.00)
ON CONFLICT (desarrollador_id) DO NOTHING;

-- 3. Proyectos aprobados con datos financieros (coherentes con p1..p7 y p10 de seed.js)
INSERT INTO devbridge.proyectos_fin (
  proyecto_id, cliente_id, desarrollador_id, titulo, presupuesto, comision_pct, pago_neto, estado_pago, liquidado
) VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000006',
   'Sistema de pedidos en línea para cafetería', 38000.00, 0.250, 28500.00, 'PAGADO', false),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000007',
   'Rastreo de flotilla en tiempo real', 95000.00, 0.220, 74100.00, 'PENDIENTE', false),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000008',
   'App de citas para clínica dental', 52000.00, 0.250, 39000.00, 'PENDIENTE', false),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000005', NULL,
   'Portal inmobiliario con buscador', 60000.00, 0.250, 45000.00, 'PENDIENTE', false),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000002', NULL,
   'Tienda en línea de café de especialidad', 45000.00, 0.200, 36000.00, 'PENDIENTE', false),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000003', NULL,
   'Chatbot de atención a clientes con IA', 30000.00, 0.300, 21000.00, 'PENDIENTE', false),
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000010',
   'Sistema de inventario de insumos', 70000.00, 0.250, 52500.00, 'PENDIENTE', false),
  ('20000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000003', NULL,
   'Panel de analítica de entregas', 40000.00, 0.250, 30000.00, 'PENDIENTE', false)
ON CONFLICT (proyecto_id) DO NOTHING;

-- 4. Pago confirmado del proyecto p1 (ENTREGADO y PAGADO)
INSERT INTO devbridge.pagos (
  id, proyecto_id, cliente_id, proveedor, session_id, monto, moneda, estado, creado_en, pagado_en
) VALUES (
  '30000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  'demo',
  'demo_seed_p1',
  38000.00,
  'MXN',
  'PAGADO',
  now() - interval '4 days',
  now() - interval '4 days'
)
ON CONFLICT (session_id) DO NOTHING;

-- 5. Liquidación idempotente de p1 (abona 28,500 MXN a Luis Chan)
SELECT * FROM devbridge.fn_liquidar_proyecto('20000000-0000-4000-8000-000000000001');

-- 6. Solicitud de retiro de ejemplo pendiente de revisión para Luis Chan
INSERT INTO devbridge.retiros (
  id, desarrollador_id, monto, estado, nota, solicitado_en
) VALUES (
  '40000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000006',
  8500.00,
  'SOLICITADO',
  'Transferencia a cuenta CLABE terminación 4821',
  now() - interval '1 day'
)
ON CONFLICT (id) DO NOTHING;

-- 7. Evento inicial en auditoría (solo si está vacía)
INSERT INTO devbridge.auditoria (usuario_id, actor, accion, objetivo, detalle, ip)
SELECT
  '10000000-0000-4000-8000-000000000001',
  'Angel Dzul',
  'SISTEMA_INICIALIZADO',
  'devbridge',
  'Carga inicial de datos financieros de demostración',
  '127.0.0.1'
WHERE NOT EXISTS (SELECT 1 FROM devbridge.auditoria);
