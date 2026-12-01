-- ============================================================================
-- DevBridge Studios — Seguridad, roles, privilegios y RLS en PostgreSQL
-- ============================================================================
-- Variables requeridas de psql (NUNCA escribir contraseñas reales en el repo):
--   psql "$PG_ADMIN_URL" -v ON_ERROR_STOP=1 \
--     -v pass_owner='CAMBIA_PASS_OWNER' \
--     -v pass_app='CAMBIA_PASS_APP' \
--     -v pass_analista='CAMBIA_PASS_ANALISTA' \
--     -v pass_respaldo='CAMBIA_PASS_RESPALDO' \
--     -f database/postgres/02_seguridad.sql
--
-- Roles (principio de mínimo privilegio):
--   1) devbridge_owner    : propietario del esquema devbridge (migraciones/DDL).
--   2) devbridge_app      : cuenta de la API Node.js (sin DDL; append-only en auditoria y movimientos).
--   3) devbridge_analista : lectura de reportes/vistas sin PII (sin email, sin ip, sin filas crudas de billeteras/retiros).
--   4) devbridge_respaldo : lectura total exclusiva para pg_dump (sin escritura ni DDL).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Creación idempotente de roles y asignación de contraseñas parametrizadas
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'devbridge_owner') THEN
    CREATE ROLE devbridge_owner NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'devbridge_app') THEN
    CREATE ROLE devbridge_app LOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'devbridge_analista') THEN
    CREATE ROLE devbridge_analista LOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'devbridge_respaldo') THEN
    CREATE ROLE devbridge_respaldo LOGIN;
  END IF;
END $$;

ALTER ROLE devbridge_owner    WITH LOGIN PASSWORD :'pass_owner';
ALTER ROLE devbridge_app      WITH LOGIN PASSWORD :'pass_app';
ALTER ROLE devbridge_analista WITH LOGIN PASSWORD :'pass_analista';
ALTER ROLE devbridge_respaldo WITH LOGIN PASSWORD :'pass_respaldo';

-- ----------------------------------------------------------------------------
-- 2. Endurecimiento de esquema public y timeouts por rol
-- ----------------------------------------------------------------------------
REVOKE ALL ON SCHEMA public FROM PUBLIC;

ALTER ROLE devbridge_owner    SET search_path = devbridge, public;
ALTER ROLE devbridge_owner    SET statement_timeout = '60s';
ALTER ROLE devbridge_owner    SET lock_timeout = '10s';

ALTER ROLE devbridge_app      SET search_path = devbridge, public;
ALTER ROLE devbridge_app      SET statement_timeout = '15s';
ALTER ROLE devbridge_app      SET lock_timeout = '5s';

ALTER ROLE devbridge_analista SET search_path = devbridge, public;
ALTER ROLE devbridge_analista SET statement_timeout = '30s';
ALTER ROLE devbridge_analista SET lock_timeout = '5s';

ALTER ROLE devbridge_respaldo SET search_path = devbridge, public;
ALTER ROLE devbridge_respaldo SET statement_timeout = '10min';
ALTER ROLE devbridge_respaldo SET lock_timeout = '30s';

-- ----------------------------------------------------------------------------
-- 3. Propiedad del esquema devbridge y privilegios por defecto
-- ----------------------------------------------------------------------------
-- Nota: en servicios administrados como Neon, el usuario actual debe ser miembro de devbridge_owner
-- para transferir la propiedad; el bloque DO intenta otorgarlo sin fallar en entornos restringidos.
DO $$
BEGIN
  EXECUTE format('GRANT devbridge_owner TO %I', current_user);
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER SCHEMA devbridge OWNER TO devbridge_owner;
ALTER TABLE devbridge.usuarios      OWNER TO devbridge_owner;
ALTER TABLE devbridge.proyectos_fin OWNER TO devbridge_owner;
ALTER TABLE devbridge.pagos         OWNER TO devbridge_owner;
ALTER TABLE devbridge.billeteras    OWNER TO devbridge_owner;
ALTER TABLE devbridge.retiros       OWNER TO devbridge_owner;
ALTER TABLE devbridge.movimientos   OWNER TO devbridge_owner;
ALTER TABLE devbridge.auditoria     OWNER TO devbridge_owner;
ALTER TABLE devbridge.respaldos     OWNER TO devbridge_owner;
ALTER VIEW  devbridge.v_resumen_financiero       OWNER TO devbridge_owner;
ALTER VIEW  devbridge.v_ganancias_desarrollador  OWNER TO devbridge_owner;
ALTER FUNCTION devbridge.fn_bloquear_mutacion_append_only() OWNER TO devbridge_owner;
ALTER FUNCTION devbridge.fn_liquidar_proyecto(uuid) OWNER TO devbridge_owner;
ALTER FUNCTION devbridge.fn_resolver_retiro(uuid, uuid, boolean, text) OWNER TO devbridge_owner;
ALTER FUNCTION devbridge.fn_reembolsar_pago(uuid, text) OWNER TO devbridge_owner;

REVOKE ALL ON SCHEMA devbridge FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA devbridge FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA devbridge FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA devbridge FROM PUBLIC;

-- ----------------------------------------------------------------------------
-- 4. Privilegios de devbridge_app (backend Express: sin DDL, sin borrar contabilidad)
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA devbridge TO devbridge_app;

-- Tablas operativas: SELECT, INSERT, UPDATE (DELETE solo en usuarios cuando no hay proyectos)
GRANT SELECT, INSERT, UPDATE, DELETE ON devbridge.usuarios TO devbridge_app;
GRANT SELECT, INSERT, UPDATE ON
  devbridge.proyectos_fin,
  devbridge.pagos,
  devbridge.billeteras,
  devbridge.retiros,
  devbridge.respaldos
TO devbridge_app;

-- Tablas append-only: estrictamente SELECT + INSERT (sin UPDATE ni DELETE)
GRANT SELECT, INSERT ON devbridge.auditoria, devbridge.movimientos TO devbridge_app;

-- Secuencias para bigserial (movimientos.id, auditoria.id)
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA devbridge TO devbridge_app;

-- Vistas y funciones transaccionales
GRANT SELECT ON devbridge.v_resumen_financiero, devbridge.v_ganancias_desarrollador TO devbridge_app;
GRANT EXECUTE ON FUNCTION devbridge.fn_liquidar_proyecto(uuid) TO devbridge_app;
GRANT EXECUTE ON FUNCTION devbridge.fn_resolver_retiro(uuid, uuid, boolean, text) TO devbridge_app;
GRANT EXECUTE ON FUNCTION devbridge.fn_reembolsar_pago(uuid, text) TO devbridge_app;

-- ----------------------------------------------------------------------------
-- 5. Privilegios de devbridge_analista (solo lectura sin PII: sin email ni ip)
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA devbridge TO devbridge_analista;

-- Vistas agregadas (se ejecutan con permisos del propietario devbridge_owner)
GRANT SELECT ON devbridge.v_resumen_financiero, devbridge.v_ganancias_desarrollador TO devbridge_analista;

-- GRANT por columna en tablas con datos sensibles (excluye usuarios.email y auditoria.ip)
REVOKE SELECT ON devbridge.usuarios, devbridge.auditoria FROM devbridge_analista;
GRANT SELECT (id, nombre, rol, creado_en) ON devbridge.usuarios TO devbridge_analista;
GRANT SELECT (id, usuario_id, actor, accion, objetivo, detalle, creado_en) ON devbridge.auditoria TO devbridge_analista;

-- Tablas no sensibles
GRANT SELECT ON devbridge.proyectos_fin, devbridge.pagos, devbridge.respaldos TO devbridge_analista;

-- Sin acceso directo a filas individuales de billeteras/movimientos/retiros (reforzado con RLS abajo)
REVOKE ALL ON devbridge.billeteras, devbridge.movimientos, devbridge.retiros FROM devbridge_analista;

-- ----------------------------------------------------------------------------
-- 6. Privilegios de devbridge_respaldo (solo lectura total para pg_dump)
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA devbridge TO devbridge_respaldo;
GRANT SELECT ON ALL TABLES IN SCHEMA devbridge TO devbridge_respaldo;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA devbridge TO devbridge_respaldo;

-- ----------------------------------------------------------------------------
-- 7. Row Level Security (RLS) en billeteras, movimientos y retiros
-- ----------------------------------------------------------------------------
-- Defensa en profundidad: incluso si en el futuro se otorgara SELECT sobre estas tablas
-- a devbridge_analista, las políticas RLS filtran 0 filas (USING (false)) y lo obligan
-- a consumir únicamente los agregados vía v_resumen_financiero y v_ganancias_desarrollador.
-- Se crean políticas explícitas para devbridge_respaldo para que pg_dump funcione incluso
-- en PostgreSQL administrado (Neon) donde no existe privilegio de superusuario para BYPASSRLS.

ALTER TABLE devbridge.billeteras  ENABLE ROW LEVEL SECURITY;
ALTER TABLE devbridge.movimientos ENABLE ROW LEVEL SECURITY;
ALTER TABLE devbridge.retiros     ENABLE ROW LEVEL SECURITY;

-- Políticas sobre billeteras
DROP POLICY IF EXISTS pol_billeteras_app      ON devbridge.billeteras;
DROP POLICY IF EXISTS pol_billeteras_respaldo ON devbridge.billeteras;
DROP POLICY IF EXISTS pol_billeteras_analista ON devbridge.billeteras;
CREATE POLICY pol_billeteras_app      ON devbridge.billeteras FOR ALL    TO devbridge_app      USING (true) WITH CHECK (true);
CREATE POLICY pol_billeteras_respaldo ON devbridge.billeteras FOR SELECT TO devbridge_respaldo USING (true);
CREATE POLICY pol_billeteras_analista ON devbridge.billeteras FOR SELECT TO devbridge_analista USING (false);

-- Políticas sobre movimientos
DROP POLICY IF EXISTS pol_movimientos_app      ON devbridge.movimientos;
DROP POLICY IF EXISTS pol_movimientos_respaldo ON devbridge.movimientos;
DROP POLICY IF EXISTS pol_movimientos_analista ON devbridge.movimientos;
CREATE POLICY pol_movimientos_app      ON devbridge.movimientos FOR ALL    TO devbridge_app      USING (true) WITH CHECK (true);
CREATE POLICY pol_movimientos_respaldo ON devbridge.movimientos FOR SELECT TO devbridge_respaldo USING (true);
CREATE POLICY pol_movimientos_analista ON devbridge.movimientos FOR SELECT TO devbridge_analista USING (false);

-- Políticas sobre retiros
DROP POLICY IF EXISTS pol_retiros_app      ON devbridge.retiros;
DROP POLICY IF EXISTS pol_retiros_respaldo ON devbridge.retiros;
DROP POLICY IF EXISTS pol_retiros_analista ON devbridge.retiros;
CREATE POLICY pol_retiros_app      ON devbridge.retiros FOR ALL    TO devbridge_app      USING (true) WITH CHECK (true);
CREATE POLICY pol_retiros_respaldo ON devbridge.retiros FOR SELECT TO devbridge_respaldo USING (true);
CREATE POLICY pol_retiros_analista ON devbridge.retiros FOR SELECT TO devbridge_analista USING (false);

-- ----------------------------------------------------------------------------
-- 8. Privilegios por defecto para objetos futuros creados por devbridge_owner
-- ----------------------------------------------------------------------------
ALTER DEFAULT PRIVILEGES FOR ROLE devbridge_owner IN SCHEMA devbridge
  REVOKE ALL ON TABLES FROM PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE devbridge_owner IN SCHEMA devbridge
  GRANT SELECT ON TABLES TO devbridge_respaldo;

ALTER DEFAULT PRIVILEGES FOR ROLE devbridge_owner IN SCHEMA devbridge
  GRANT SELECT, INSERT, UPDATE ON TABLES TO devbridge_app;

ALTER DEFAULT PRIVILEGES FOR ROLE devbridge_owner IN SCHEMA devbridge
  GRANT USAGE, SELECT ON SEQUENCES TO devbridge_app, devbridge_respaldo;
