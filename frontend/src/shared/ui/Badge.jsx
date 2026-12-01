// Chips de estado con bordes redondeados basados en mapas de datos (OCP) y etiquetas de motor BD.
import { PHASE_MAP, SEVERITY_MAP, STATUS_MAP } from '../lib/constants.js';
import { Icon } from './Icon.jsx';

export function Badge({ variant = '', children }) {
  return <span className={`badge ${variant}`.trim()}>{children}</span>;
}

export function PhaseBadge({ phase }) {
  const key = typeof phase === 'string' ? phase : phase?.key;
  const info = PHASE_MAP[key];
  // Etiqueta en lenguaje simple (no el nombre técnico guardado en la BD, p. ej. 'Publicado (bounty)')
  const label = info?.name || (typeof phase === 'object' && phase?.name) || key;
  return <span className={`badge ${key ?? ''}`.trim()}>{label}</span>;
}

export function SeverityBadge({ value }) {
  const info = SEVERITY_MAP[value];
  return <span className={`badge ${value ?? ''}`.trim()}>{info?.label ?? value}</span>;
}

export function StatusBadge({ value }) {
  const info = STATUS_MAP[value];
  return (
    <span className={`badge st-${value ?? ''}`.trim()}>
      {info?.label ?? value?.replace('_', ' ')}
    </span>
  );
}

export function DbBadge({ engine }) {
  const norm = String(engine || '').toLowerCase();
  const isNeo = norm === 'neo4j';
  const label = isNeo ? 'Neo4j' : 'PostgreSQL';
  return (
    <span
      className={`db-tag ${isNeo ? 'db-neo4j' : 'db-pg'}`}
      title={`Fuente de datos: ${label}`}
    >
      <Icon name="Database" size={12} />
      <span>{label}</span>
    </span>
  );
}
