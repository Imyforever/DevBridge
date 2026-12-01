-- ============================================================================
-- DevBridge Studios — Esquema relacional en PostgreSQL (finanzas, auditoría y respaldos)
-- ============================================================================
-- Ejecutar como propietario/administrador:
--   psql "$PG_ADMIN_URL" -v ON_ERROR_STOP=1 -f database/postgres/01_esquema.sql
--
-- Script idempotente: puede ejecutarse múltiples veces sin destruir datos.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS devbridge;
COMMENT ON SCHEMA devbridge IS 'Esquema financiero, contable, de auditoría y bitácora de respaldos de DevBridge Studios.';

SET search_path TO devbridge, public;

-- ----------------------------------------------------------------------------
-- 1. Tipos ENUM de dominio (creación idempotente)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  CREATE TYPE devbridge.rol_usuario AS ENUM ('CLIENT', 'DEVELOPER', 'ADMIN');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE devbridge.estado_pago AS ENUM ('PENDIENTE', 'PAGADO', 'REEMBOLSADO');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE devbridge.proveedor_pago AS ENUM ('stripe', 'demo');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE devbridge.tipo_movimiento AS ENUM ('ABONO', 'RETIRO', 'REVERSO');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
-- Migración idempotente para bases creadas antes de existir REVERSO (reembolsos ya liquidados)
ALTER TYPE devbridge.tipo_movimiento ADD VALUE IF NOT EXISTS 'REVERSO';

DO $$
BEGIN
  CREATE TYPE devbridge.estado_retiro AS ENUM ('SOLICITADO', 'APROBADO', 'RECHAZADO');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE devbridge.motor_respaldo AS ENUM ('postgresql', 'neo4j');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE devbridge.estado_respaldo AS ENUM ('EN_CURSO', 'OK', 'ERROR');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Tablas principales
-- ----------------------------------------------------------------------------

-- 2.1 Espejo de usuarios (identidad sincronizada con :User en Neo4j)
CREATE TABLE IF NOT EXISTS devbridge.usuarios (
  id         uuid PRIMARY KEY,
  email      text NOT NULL UNIQUE,
  nombre     text NOT NULL,
  rol        devbridge.rol_usuario NOT NULL,
  creado_en  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE  devbridge.usuarios IS 'Espejo relacional de los nodos :User de Neo4j para integridad referencial financiera y auditoría.';
COMMENT ON COLUMN devbridge.usuarios.id IS 'UUID del usuario (idéntico a u.id en Neo4j).';
COMMENT ON COLUMN devbridge.usuarios.email IS 'Correo electrónico normalizado en minúsculas (dato sensible; restringido para analista).';
COMMENT ON COLUMN devbridge.usuarios.nombre IS 'Nombre visible del usuario.';
COMMENT ON COLUMN devbridge.usuarios.rol IS 'Rol principal: CLIENT, DEVELOPER o ADMIN.';
COMMENT ON COLUMN devbridge.usuarios.creado_en IS 'Fecha y hora de alta en UTC.';

-- 2.2 Datos financieros de cada proyecto aprobado
CREATE TABLE IF NOT EXISTS devbridge.proyectos_fin (
  proyecto_id       uuid PRIMARY KEY,
  cliente_id        uuid NOT NULL REFERENCES devbridge.usuarios(id) ON UPDATE CASCADE,
  desarrollador_id  uuid NULL REFERENCES devbridge.usuarios(id) ON UPDATE CASCADE,
  titulo            text NOT NULL,
  presupuesto       numeric(12,2) NOT NULL CHECK (presupuesto > 0),
  comision_pct      numeric(4,3) NOT NULL CHECK (comision_pct >= 0.050 AND comision_pct <= 0.500),
  pago_neto         numeric(12,2) NOT NULL CHECK (pago_neto >= 0),
  estado_pago       devbridge.estado_pago NOT NULL DEFAULT 'PENDIENTE',
  liquidado         boolean NOT NULL DEFAULT false,
  version           integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  actualizado_en    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE  devbridge.proyectos_fin IS 'Registro financiero autoritativo de proyectos aprobados (presupuesto, comisión, pago neto y liquidación).';
COMMENT ON COLUMN devbridge.proyectos_fin.proyecto_id IS 'UUID del proyecto (idéntico a p.id en Neo4j).';
COMMENT ON COLUMN devbridge.proyectos_fin.cliente_id IS 'Cliente dueño de la solicitud.';
COMMENT ON COLUMN devbridge.proyectos_fin.desarrollador_id IS 'Desarrollador que reclamó o recibió el proyecto (NULL mientras siga PUBLICADO).';
COMMENT ON COLUMN devbridge.proyectos_fin.titulo IS 'Título del proyecto para reportes financieros sin consultar Neo4j.';
COMMENT ON COLUMN devbridge.proyectos_fin.presupuesto IS 'Monto total cobrado al cliente en MXN (debe ser > 0).';
COMMENT ON COLUMN devbridge.proyectos_fin.comision_pct IS 'Porcentaje de comisión de la agencia entre 0.050 (5%) y 0.500 (50%).';
COMMENT ON COLUMN devbridge.proyectos_fin.pago_neto IS 'Monto neto a abonar al desarrollador: presupuesto * (1 - comision_pct).';
COMMENT ON COLUMN devbridge.proyectos_fin.estado_pago IS 'Estado del cobro al cliente: PENDIENTE, PAGADO o REEMBOLSADO.';
COMMENT ON COLUMN devbridge.proyectos_fin.liquidado IS 'Bandera idempotente: indica si pago_neto ya fue abonado a la billetera del desarrollador.';
COMMENT ON COLUMN devbridge.proyectos_fin.version IS 'Contador de versión para control de concurrencia optimista.';
COMMENT ON COLUMN devbridge.proyectos_fin.actualizado_en IS 'Última modificación del registro financiero.';

-- 2.3 Pagos de clientes (reemplaza al nodo :Payment de Neo4j)
CREATE TABLE IF NOT EXISTS devbridge.pagos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proyecto_id uuid NOT NULL REFERENCES devbridge.proyectos_fin(proyecto_id) ON UPDATE CASCADE,
  cliente_id  uuid NOT NULL REFERENCES devbridge.usuarios(id) ON UPDATE CASCADE,
  proveedor   devbridge.proveedor_pago NOT NULL,
  session_id  text NOT NULL UNIQUE,
  monto       numeric(12,2) NOT NULL CHECK (monto > 0),
  moneda      char(3) NOT NULL DEFAULT 'MXN',
  estado      devbridge.estado_pago NOT NULL DEFAULT 'PENDIENTE',
  creado_en   timestamptz NOT NULL DEFAULT now(),
  pagado_en   timestamptz NULL
);

COMMENT ON TABLE  devbridge.pagos IS 'Intentos y confirmaciones de cobro al cliente (Stripe Checkout o modo demo) con idempotencia por session_id.';
COMMENT ON COLUMN devbridge.pagos.id IS 'Identificador único del pago.';
COMMENT ON COLUMN devbridge.pagos.proyecto_id IS 'Proyecto asociado al pago.';
COMMENT ON COLUMN devbridge.pagos.cliente_id IS 'Cliente que inició el pago.';
COMMENT ON COLUMN devbridge.pagos.proveedor IS 'Pasarela utilizada: stripe o demo.';
COMMENT ON COLUMN devbridge.pagos.session_id IS 'Identificador único de sesión de la pasarela (garantiza webhooks idempotentes).';
COMMENT ON COLUMN devbridge.pagos.monto IS 'Monto cobrado en moneda indicada (> 0).';
COMMENT ON COLUMN devbridge.pagos.moneda IS 'Código ISO-4217 de 3 letras (por defecto MXN).';
COMMENT ON COLUMN devbridge.pagos.estado IS 'Estado del pago: PENDIENTE, PAGADO o REEMBOLSADO.';
COMMENT ON COLUMN devbridge.pagos.creado_en IS 'Fecha de creación de la sesión de pago.';
COMMENT ON COLUMN devbridge.pagos.pagado_en IS 'Fecha de confirmación efectiva del pago.';

-- 2.4 Billeteras de desarrolladores
CREATE TABLE IF NOT EXISTS devbridge.billeteras (
  desarrollador_id uuid PRIMARY KEY REFERENCES devbridge.usuarios(id) ON UPDATE CASCADE,
  saldo            numeric(12,2) NOT NULL DEFAULT 0.00 CHECK (saldo >= 0),
  version          integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  actualizado_en   timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE  devbridge.billeteras IS 'Saldo disponible acumulado por cada desarrollador. Invariante estricto: saldo >= 0.';
COMMENT ON COLUMN devbridge.billeteras.desarrollador_id IS 'UUID del desarrollador propietario de la billetera.';
COMMENT ON COLUMN devbridge.billeteras.saldo IS 'Saldo disponible actual en MXN (nunca negativo).';
COMMENT ON COLUMN devbridge.billeteras.version IS 'Versión para detección de concurrencia.';
COMMENT ON COLUMN devbridge.billeteras.actualizado_en IS 'Último abono o retiro aplicado a la billetera.';

-- 2.5 Solicitudes de retiro
CREATE TABLE IF NOT EXISTS devbridge.retiros (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  desarrollador_id  uuid NOT NULL REFERENCES devbridge.billeteras(desarrollador_id) ON UPDATE CASCADE,
  monto             numeric(12,2) NOT NULL CHECK (monto > 0),
  estado            devbridge.estado_retiro NOT NULL DEFAULT 'SOLICITADO',
  nota              text NULL,
  solicitado_en     timestamptz NOT NULL DEFAULT now(),
  resuelto_en       timestamptz NULL,
  resuelto_por      uuid NULL REFERENCES devbridge.usuarios(id) ON UPDATE CASCADE
);

COMMENT ON TABLE  devbridge.retiros IS 'Solicitudes de retiro de saldo de desarrolladores y su resolución por un administrador.';
COMMENT ON COLUMN devbridge.retiros.id IS 'UUID de la solicitud de retiro.';
COMMENT ON COLUMN devbridge.retiros.desarrollador_id IS 'Desarrollador que solicita el retiro.';
COMMENT ON COLUMN devbridge.retiros.monto IS 'Monto solicitado en MXN (> 0).';
COMMENT ON COLUMN devbridge.retiros.estado IS 'Estado del retiro: SOLICITADO, APROBADO o RECHAZADO.';
COMMENT ON COLUMN devbridge.retiros.nota IS 'Comentario opcional del administrador (referencia bancaria o motivo de rechazo).';
COMMENT ON COLUMN devbridge.retiros.solicitado_en IS 'Fecha y hora en que el desarrollador solicitó el retiro.';
COMMENT ON COLUMN devbridge.retiros.resuelto_en IS 'Fecha y hora de aprobación o rechazo.';
COMMENT ON COLUMN devbridge.retiros.resuelto_por IS 'UUID del administrador que resolvió el retiro.';

-- 2.6 Movimientos contables (bitácora inmutable append-only)
CREATE TABLE IF NOT EXISTS devbridge.movimientos (
  id                bigserial PRIMARY KEY,
  desarrollador_id  uuid NOT NULL REFERENCES devbridge.billeteras(desarrollador_id) ON UPDATE CASCADE,
  proyecto_id       uuid NULL REFERENCES devbridge.proyectos_fin(proyecto_id) ON UPDATE CASCADE,
  retiro_id         uuid NULL REFERENCES devbridge.retiros(id) ON UPDATE CASCADE,
  tipo              devbridge.tipo_movimiento NOT NULL,
  monto             numeric(12,2) NOT NULL CHECK (monto > 0),
  saldo_resultante  numeric(12,2) NOT NULL CHECK (saldo_resultante >= 0),
  creado_en         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_movimiento_referencia CHECK (
    (tipo IN ('ABONO', 'REVERSO') AND proyecto_id IS NOT NULL AND retiro_id IS NULL)
    OR
    (tipo = 'RETIRO' AND retiro_id IS NOT NULL AND proyecto_id IS NULL)
  )
);

-- Actualiza la restricción en bases ya creadas (REVERSO referencia al proyecto reembolsado)
ALTER TABLE devbridge.movimientos DROP CONSTRAINT IF EXISTS chk_movimiento_referencia;
ALTER TABLE devbridge.movimientos ADD CONSTRAINT chk_movimiento_referencia CHECK (
  (tipo::text IN ('ABONO', 'REVERSO') AND proyecto_id IS NOT NULL AND retiro_id IS NULL)
  OR
  (tipo::text = 'RETIRO' AND retiro_id IS NOT NULL AND proyecto_id IS NULL)
);

COMMENT ON TABLE  devbridge.movimientos IS 'Libro mayor contable append-only de abonos y retiros por billetera (protegido contra UPDATE/DELETE por trigger).';
COMMENT ON COLUMN devbridge.movimientos.id IS 'Folio secuencial inmutable del movimiento.';
COMMENT ON COLUMN devbridge.movimientos.desarrollador_id IS 'Desarrollador titular de la billetera afectada.';
COMMENT ON COLUMN devbridge.movimientos.proyecto_id IS 'Proyecto liquidado (ABONO) o reembolsado (REVERSO).';
COMMENT ON COLUMN devbridge.movimientos.retiro_id IS 'Retiro aprobado cuando tipo = RETIRO.';
COMMENT ON COLUMN devbridge.movimientos.tipo IS 'Naturaleza contable: ABONO (entrada), RETIRO (salida por retiro) o REVERSO (salida por reembolso de un proyecto ya liquidado).';
COMMENT ON COLUMN devbridge.movimientos.monto IS 'Importe positivo del movimiento en MXN.';
COMMENT ON COLUMN devbridge.movimientos.saldo_resultante IS 'Saldo exacto de la billetera inmediatamente después de aplicar el movimiento.';
COMMENT ON COLUMN devbridge.movimientos.creado_en IS 'Marca de tiempo del asiento contable.';

-- 2.7 Bitácora de auditoría (inmutable append-only)
CREATE TABLE IF NOT EXISTS devbridge.auditoria (
  id          bigserial PRIMARY KEY,
  usuario_id  uuid NULL REFERENCES devbridge.usuarios(id) ON DELETE SET NULL,
  actor       text NOT NULL DEFAULT 'sistema',
  accion      text NOT NULL,
  objetivo    text NOT NULL DEFAULT '',
  detalle     text NOT NULL DEFAULT '',
  ip          text NOT NULL DEFAULT '',
  creado_en   timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE  devbridge.auditoria IS 'Bitácora inmutable append-only de eventos de seguridad, negocio e inconsistencias duales.';
COMMENT ON COLUMN devbridge.auditoria.id IS 'Folio secuencial del evento de auditoría.';
COMMENT ON COLUMN devbridge.auditoria.usuario_id IS 'Usuario que ejecutó la acción (NULL para procesos automáticos o anónimos).';
COMMENT ON COLUMN devbridge.auditoria.actor IS 'Nombre legible del actor al momento del evento.';
COMMENT ON COLUMN devbridge.auditoria.accion IS 'Código de acción (p. ej. PROYECTO_APROBADO, RETIRO_APROBADO, INCONSISTENCIA_DUAL).';
COMMENT ON COLUMN devbridge.auditoria.objetivo IS 'Identificador o correo del recurso afectado.';
COMMENT ON COLUMN devbridge.auditoria.detalle IS 'Resumen descriptivo de los parámetros o resultado.';
COMMENT ON COLUMN devbridge.auditoria.ip IS 'Dirección IP de origen (dato sensible; restringido para analista).';
COMMENT ON COLUMN devbridge.auditoria.creado_en IS 'Fecha y hora del evento.';

-- 2.8 Bitácora de respaldos
CREATE TABLE IF NOT EXISTS devbridge.respaldos (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  motor         devbridge.motor_respaldo NOT NULL,
  archivo       text NULL,
  tamano_bytes  bigint NULL CHECK (tamano_bytes IS NULL OR tamano_bytes >= 0),
  sha256        char(64) NULL,
  destino       text NOT NULL DEFAULT 'local',
  estado        devbridge.estado_respaldo NOT NULL DEFAULT 'EN_CURSO',
  error         text NULL,
  iniciado_en   timestamptz NOT NULL DEFAULT now(),
  terminado_en  timestamptz NULL
);

COMMENT ON TABLE  devbridge.respaldos IS 'Bitácora de ejecuciones de respaldo y replicación remota de PostgreSQL y Neo4j.';
COMMENT ON COLUMN devbridge.respaldos.id IS 'UUID de la corrida de respaldo.';
COMMENT ON COLUMN devbridge.respaldos.motor IS 'Motor respaldado: postgresql o neo4j.';
COMMENT ON COLUMN devbridge.respaldos.archivo IS 'Nombre o ruta relativa del archivo generado (.dump o .cypher.gz).';
COMMENT ON COLUMN devbridge.respaldos.tamano_bytes IS 'Tamaño final del archivo en bytes.';
COMMENT ON COLUMN devbridge.respaldos.sha256 IS 'Suma de verificación SHA-256 hexadecimal para validar integridad del respaldo.';
COMMENT ON COLUMN devbridge.respaldos.destino IS 'Destino de almacenamiento/réplica (p. ej. local, local+neon_replica, local+aura).';
COMMENT ON COLUMN devbridge.respaldos.estado IS 'Estado del proceso: EN_CURSO, OK o ERROR.';
COMMENT ON COLUMN devbridge.respaldos.error IS 'Mensaje de error si el respaldo falló.';
COMMENT ON COLUMN devbridge.respaldos.iniciado_en IS 'Inicio del respaldo.';
COMMENT ON COLUMN devbridge.respaldos.terminado_en IS 'Fin del respaldo.';

-- ----------------------------------------------------------------------------
-- 3. Índices optimizados para cada filtro y ordenamiento del backend
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_auditoria_creado_en
  ON devbridge.auditoria (creado_en DESC);

CREATE INDEX IF NOT EXISTS idx_auditoria_accion_creado_en
  ON devbridge.auditoria (accion, creado_en DESC);

CREATE INDEX IF NOT EXISTS idx_movimientos_dev_creado_en
  ON devbridge.movimientos (desarrollador_id, creado_en DESC);

-- Índice parcial: acelera consultas de retiros pendientes de aprobación
CREATE INDEX IF NOT EXISTS idx_retiros_solicitados
  ON devbridge.retiros (solicitado_en)
  WHERE estado = 'SOLICITADO';

CREATE INDEX IF NOT EXISTS idx_retiros_dev_solicitado
  ON devbridge.retiros (desarrollador_id, solicitado_en DESC);

CREATE INDEX IF NOT EXISTS idx_pagos_proyecto
  ON devbridge.pagos (proyecto_id, creado_en DESC);

CREATE INDEX IF NOT EXISTS idx_pagos_estado_creado
  ON devbridge.pagos (estado, creado_en DESC);

CREATE INDEX IF NOT EXISTS idx_proyectos_fin_dev
  ON devbridge.proyectos_fin (desarrollador_id);

CREATE INDEX IF NOT EXISTS idx_proyectos_fin_estado
  ON devbridge.proyectos_fin (estado_pago);

CREATE INDEX IF NOT EXISTS idx_respaldos_iniciado
  ON devbridge.respaldos (iniciado_en DESC);

-- ----------------------------------------------------------------------------
-- 4. Triggers append-only (impiden UPDATE y DELETE en auditoria y movimientos)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION devbridge.fn_bloquear_mutacion_append_only()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'La tabla %.% es de solo inserción (append-only); no se permite %',
    TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP
    USING ERRCODE = '55000';
END;
$$;

COMMENT ON FUNCTION devbridge.fn_bloquear_mutacion_append_only()
  IS 'Garantiza inmutabilidad contable y de auditoría bloqueando UPDATE y DELETE.';

DROP TRIGGER IF EXISTS trg_auditoria_append_only ON devbridge.auditoria;
CREATE TRIGGER trg_auditoria_append_only
  BEFORE UPDATE OR DELETE ON devbridge.auditoria
  FOR EACH ROW
  EXECUTE FUNCTION devbridge.fn_bloquear_mutacion_append_only();

DROP TRIGGER IF EXISTS trg_movimientos_append_only ON devbridge.movimientos;
CREATE TRIGGER trg_movimientos_append_only
  BEFORE UPDATE OR DELETE ON devbridge.movimientos
  FOR EACH ROW
  EXECUTE FUNCTION devbridge.fn_bloquear_mutacion_append_only();

-- ----------------------------------------------------------------------------
-- 5. Vistas analíticas y financieras (seguras para devbridge_analista)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW devbridge.v_resumen_financiero AS
SELECT
  COALESCE((SELECT SUM(presupuesto) FROM devbridge.proyectos_fin WHERE estado_pago = 'PAGADO'), 0.00)::numeric(12,2) AS ingresos,
  COALESCE((SELECT SUM(presupuesto - pago_neto) FROM devbridge.proyectos_fin WHERE estado_pago = 'PAGADO'), 0.00)::numeric(12,2) AS comisiones,
  COALESCE((SELECT SUM(monto) FROM devbridge.pagos WHERE estado = 'PENDIENTE'), 0.00)::numeric(12,2) AS pagos_pendientes,
  COALESCE((SELECT SUM(saldo) FROM devbridge.billeteras), 0.00)::numeric(12,2) AS saldo_billeteras,
  COALESCE((SELECT SUM(monto) FROM devbridge.retiros WHERE estado = 'SOLICITADO'), 0.00)::numeric(12,2) AS retiros_pendientes;

COMMENT ON VIEW devbridge.v_resumen_financiero IS 'Resumen financiero global de la agencia en MXN sin exponer datos personales.';

CREATE OR REPLACE VIEW devbridge.v_ganancias_desarrollador AS
SELECT
  u.id AS desarrollador_id,
  u.nombre,
  COUNT(DISTINCT pf.proyecto_id) FILTER (WHERE pf.liquidado) AS proyectos_liquidados,
  COALESCE((SELECT SUM(CASE WHEN m.tipo::text = 'ABONO' THEN m.monto ELSE -m.monto END) FROM devbridge.movimientos m WHERE m.desarrollador_id = u.id AND m.tipo::text IN ('ABONO', 'REVERSO')), 0.00)::numeric(12,2) AS total_ganado,
  COALESCE((SELECT SUM(m.monto) FROM devbridge.movimientos m WHERE m.desarrollador_id = u.id AND m.tipo = 'RETIRO'), 0.00)::numeric(12,2) AS total_retirado,
  COALESCE(b.saldo, 0.00)::numeric(12,2) AS saldo_actual,
  b.actualizado_en
FROM devbridge.usuarios u
LEFT JOIN devbridge.billeteras b ON b.desarrollador_id = u.id
LEFT JOIN devbridge.proyectos_fin pf ON pf.desarrollador_id = u.id
WHERE u.rol = 'DEVELOPER'
GROUP BY u.id, u.nombre, b.saldo, b.actualizado_en;

COMMENT ON VIEW devbridge.v_ganancias_desarrollador IS 'Agregado de ganancias y saldo por desarrollador sin exponer correo ni detalle individual de retiros.';

-- ----------------------------------------------------------------------------
-- 6. Funciones PL/pgSQL transaccionales con bloqueo pesimista (FOR UPDATE)
-- ----------------------------------------------------------------------------

-- 6.1 Liquidación idempotente de un proyecto entregado y pagado
CREATE OR REPLACE FUNCTION devbridge.fn_liquidar_proyecto(p_proyecto_id uuid)
RETURNS TABLE (
  liquidado boolean,
  pago_neto numeric(12,2),
  saldo_resultante numeric(12,2)
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_proy  devbridge.proyectos_fin%ROWTYPE;
  v_saldo numeric(12,2);
BEGIN
  -- Bloqueo pesimista sobre el proyecto para serializar liquidaciones concurrentes
  SELECT *
    INTO v_proy
    FROM devbridge.proyectos_fin
   WHERE proyecto_id = p_proyecto_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proyecto financiero no encontrado: %', p_proyecto_id
      USING ERRCODE = 'DB404';
  END IF;

  -- Idempotencia: si ya fue liquidado antes, devuelve el saldo actual sin duplicar abono
  IF v_proy.liquidado THEN
    SELECT b.saldo
      INTO v_saldo
      FROM devbridge.billeteras b
     WHERE b.desarrollador_id = v_proy.desarrollador_id;

    RETURN QUERY SELECT false, v_proy.pago_neto, COALESCE(v_saldo, 0.00::numeric(12,2));
    RETURN;
  END IF;

  IF v_proy.desarrollador_id IS NULL THEN
    RAISE EXCEPTION 'El proyecto % no tiene desarrollador asignado para liquidar', p_proyecto_id
      USING ERRCODE = 'DB003';
  END IF;

  -- Garantiza que la billetera exista antes de tomar el candado de fila
  INSERT INTO devbridge.billeteras (desarrollador_id, saldo)
  VALUES (v_proy.desarrollador_id, 0.00)
  ON CONFLICT (desarrollador_id) DO NOTHING;

  SELECT b.saldo
    INTO v_saldo
    FROM devbridge.billeteras b
   WHERE b.desarrollador_id = v_proy.desarrollador_id
     FOR UPDATE;

  v_saldo := ROUND(v_saldo + v_proy.pago_neto, 2);

  UPDATE devbridge.billeteras
     SET saldo = v_saldo,
         version = version + 1,
         actualizado_en = now()
   WHERE desarrollador_id = v_proy.desarrollador_id;

  INSERT INTO devbridge.movimientos (
    desarrollador_id, proyecto_id, retiro_id, tipo, monto, saldo_resultante
  )
  VALUES (
    v_proy.desarrollador_id, p_proyecto_id, NULL, 'ABONO', v_proy.pago_neto, v_saldo
  );

  UPDATE devbridge.proyectos_fin
     SET liquidado = true,
         version = version + 1,
         actualizado_en = now()
   WHERE proyecto_id = p_proyecto_id;

  RETURN QUERY SELECT true, v_proy.pago_neto, v_saldo;
END;
$$;

COMMENT ON FUNCTION devbridge.fn_liquidar_proyecto(uuid)
  IS 'Abona pago_neto a la billetera del desarrollador usando SELECT FOR UPDATE; es idempotente mediante proyectos_fin.liquidado.';

-- 6.2 Resolución atómica de retiros (aprobar o rechazar) con códigos SQLSTATE propios
--   DB001 -> SALDO_INSUFICIENTE (409)
--   DB002 -> RETIRO_YA_RESUELTO (409)
--   DB404 -> NOT_FOUND (404)
CREATE OR REPLACE FUNCTION devbridge.fn_resolver_retiro(
  p_retiro_id uuid,
  p_admin_id  uuid,
  p_aprobar   boolean,
  p_nota      text DEFAULT NULL
)
RETURNS devbridge.retiros
LANGUAGE plpgsql
AS $$
DECLARE
  v_retiro devbridge.retiros%ROWTYPE;
  v_saldo  numeric(12,2);
BEGIN
  -- 1) Bloquea la solicitud de retiro para evitar doble resolución concurrente
  SELECT *
    INTO v_retiro
    FROM devbridge.retiros
   WHERE id = p_retiro_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Retiro no encontrado: %', p_retiro_id
      USING ERRCODE = 'DB404';
  END IF;

  IF v_retiro.estado <> 'SOLICITADO' THEN
    RAISE EXCEPTION 'El retiro % ya fue resuelto con estado %', p_retiro_id, v_retiro.estado
      USING ERRCODE = 'DB002';
  END IF;

  -- 2) Bloquea la billetera para serializar múltiples aprobaciones sobre el mismo desarrollador
  SELECT b.saldo
    INTO v_saldo
    FROM devbridge.billeteras b
   WHERE b.desarrollador_id = v_retiro.desarrollador_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Billetera no encontrada para el desarrollador %', v_retiro.desarrollador_id
      USING ERRCODE = 'DB001';
  END IF;

  IF p_aprobar THEN
    IF v_saldo < v_retiro.monto THEN
      RAISE EXCEPTION 'Saldo insuficiente: disponible %, solicitado %', v_saldo, v_retiro.monto
        USING ERRCODE = 'DB001';
    END IF;

    v_saldo := ROUND(v_saldo - v_retiro.monto, 2);

    UPDATE devbridge.billeteras
       SET saldo = v_saldo,
           version = version + 1,
           actualizado_en = now()
     WHERE desarrollador_id = v_retiro.desarrollador_id;

    INSERT INTO devbridge.movimientos (
      desarrollador_id, proyecto_id, retiro_id, tipo, monto, saldo_resultante
    )
    VALUES (
      v_retiro.desarrollador_id, NULL, p_retiro_id, 'RETIRO', v_retiro.monto, v_saldo
    );

    UPDATE devbridge.retiros
       SET estado = 'APROBADO',
           nota = COALESCE(NULLIF(BTRIM(p_nota), ''), nota),
           resuelto_en = now(),
           resuelto_por = p_admin_id
     WHERE id = p_retiro_id
     RETURNING * INTO v_retiro;
  ELSE
    UPDATE devbridge.retiros
       SET estado = 'RECHAZADO',
           nota = COALESCE(NULLIF(BTRIM(p_nota), ''), nota),
           resuelto_en = now(),
           resuelto_por = p_admin_id
     WHERE id = p_retiro_id
     RETURNING * INTO v_retiro;
  END IF;

  RETURN v_retiro;
END;
$$;

COMMENT ON FUNCTION devbridge.fn_resolver_retiro(uuid, uuid, boolean, text)
  IS 'Resuelve atómicamente un retiro bloqueando retiros y billeteras con FOR UPDATE; lanza SQLSTATE DB001 (saldo insuficiente) o DB002 (ya resuelto).';

-- 6.3 Reembolso atómico de un pago confirmado (actualiza pagos y proyectos_fin con FOR UPDATE)
--   DB004 -> CONFLICT (409: pago no confirmado o ya reembolsado)
--   DB404 -> NOT_FOUND (404: pago inexistente)
CREATE OR REPLACE FUNCTION devbridge.fn_reembolsar_pago(
  p_pago_id uuid,
  p_motivo  text DEFAULT NULL
)
RETURNS devbridge.pagos
LANGUAGE plpgsql
AS $$
DECLARE
  v_pago  devbridge.pagos%ROWTYPE;
  v_proy  devbridge.proyectos_fin%ROWTYPE;
  v_saldo numeric(12,2);
BEGIN
  -- 1) Bloquea el pago para serializar reembolsos concurrentes del mismo cobro
  SELECT * INTO v_pago FROM devbridge.pagos WHERE id = p_pago_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pago no encontrado: %', p_pago_id USING ERRCODE = 'DB404';
  END IF;
  IF v_pago.estado <> 'PAGADO' THEN
    RAISE EXCEPTION 'El pago % no puede reembolsarse desde el estado %', p_pago_id, v_pago.estado
      USING ERRCODE = 'DB004';
  END IF;

  -- 2) Bloquea el registro financiero del proyecto
  SELECT * INTO v_proy FROM devbridge.proyectos_fin WHERE proyecto_id = v_pago.proyecto_id FOR UPDATE;

  -- 3) Si ya se liquidó al programador, revierte el abono bloqueando su billetera
  IF FOUND AND v_proy.liquidado THEN
    SELECT saldo INTO v_saldo FROM devbridge.billeteras
     WHERE desarrollador_id = v_proy.desarrollador_id FOR UPDATE;
    IF v_saldo IS NULL OR v_saldo < v_proy.pago_neto THEN
      RAISE EXCEPTION 'Saldo insuficiente para revertir la liquidación del pago %', p_pago_id
        USING ERRCODE = 'DB001';
    END IF;
    v_saldo := v_saldo - v_proy.pago_neto;
    UPDATE devbridge.billeteras
       SET saldo = v_saldo, version = version + 1, actualizado_en = now()
     WHERE desarrollador_id = v_proy.desarrollador_id;
    INSERT INTO devbridge.movimientos (desarrollador_id, proyecto_id, retiro_id, tipo, monto, saldo_resultante)
    VALUES (v_proy.desarrollador_id, v_proy.proyecto_id, NULL, 'REVERSO', v_proy.pago_neto, v_saldo);
  END IF;

  -- 4) Marca el pago y el proyecto como reembolsados (incrementa versión para bloqueo optimista)
  UPDATE devbridge.pagos SET estado = 'REEMBOLSADO' WHERE id = p_pago_id RETURNING * INTO v_pago;
  UPDATE devbridge.proyectos_fin
     SET estado_pago = 'REEMBOLSADO', liquidado = false, version = version + 1, actualizado_en = now()
   WHERE proyecto_id = v_pago.proyecto_id;

  RETURN v_pago;
END;
$$;

COMMENT ON FUNCTION devbridge.fn_reembolsar_pago(uuid, text)
  IS 'Marca un pago confirmado como REEMBOLSADO y actualiza proyectos_fin atómicamente con FOR UPDATE; si ya estaba liquidado revierte el abono en la billetera (movimiento REVERSO, FOR UPDATE); lanza DB004 si el pago no está PAGADO y DB001 si el saldo no alcanza.';
