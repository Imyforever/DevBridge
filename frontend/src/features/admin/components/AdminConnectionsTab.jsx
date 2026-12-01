// Pestaña de Conexiones: estado en vivo de PostgreSQL (remota) y Neo4j Enterprise.
import { backupApi } from '../../../services/backupApi.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { DbBadge, ErrorState, Icon, Skeleton } from '../../../shared/ui/index.js';

function ConnectionCard({ title, engine, status, fields }) {
  const ok = Boolean(status?.ok);
  return (
    <section className="card stack" aria-label={`Estado de ${title}`}>
      <div className="row between">
        <div className="row">
          <span className="conn-icon">
            <Icon name="Server" size={20} />
          </span>
          <div>
            <h3 style={{ margin: 0 }}>{title}</h3>
            <DbBadge engine={engine} />
          </div>
        </div>
        <span className={`badge ${ok ? 'st-OK' : 'st-ERROR'}`}>
          <Icon name={ok ? 'CheckCircle2' : 'XCircle'} size={14} />
          <span>{ok ? 'Conectado' : 'Sin conexión'}</span>
        </span>
      </div>

      <dl className="conn-dl">
        {fields.map(({ label, value, mono }) => (
          <div key={label} className="conn-dl-row">
            <dt>{label}</dt>
            <dd className="tabular">{mono && value ? <code>{value}</code> : value || '—'}</dd>
          </div>
        ))}
      </dl>

      {!ok && status?.error && (
        <div className="alert-inline" role="alert">
          <Icon name="AlertTriangle" size={16} />
          <span>{status.error}</span>
        </div>
      )}
    </section>
  );
}

export function AdminConnectionsTab() {
  const { data, loading, error, reload } = useApi(backupApi.dbStatusPath());

  const pg = data?.postgres;
  const neo = data?.neo4j;

  return (
    <div className="stack">
      <div className="card row between">
        <div>
          <h2 style={{ margin: 0 }}>
            Conexiones a <span className="hl-gold">bases de datos</span>
          </h2>
          <p className="muted small" style={{ margin: 0 }}>
            Verificación en tiempo real de la conexión remota a PostgreSQL y Neo4j Enterprise.
          </p>
        </div>
        <button type="button" className="btn-sm btn-primary" onClick={reload} disabled={loading}>
          <Icon name="RefreshCw" size={15} />
          <span>{loading ? 'Probando…' : 'Probar conexiones'}</span>
        </button>
      </div>

      {loading && !data ? (
        <div className="grid grid-2">
          <div className="card">
            <Skeleton rows={5} />
          </div>
          <div className="card">
            <Skeleton rows={5} />
          </div>
        </div>
      ) : error && !data ? (
        <div className="card">
          <ErrorState
            title="No pudimos verificar las conexiones"
            message={error}
            onRetry={reload}
          />
        </div>
      ) : data ? (
        <div className="grid grid-2">
          <ConnectionCard
            title="PostgreSQL"
            engine="postgresql"
            status={pg}
            fields={[
              { label: 'Host remoto', value: pg?.host, mono: true },
              { label: 'Base de datos', value: pg?.baseDatos },
              { label: 'Versión', value: pg?.version },
              { label: 'Usuario conectado', value: pg?.usuario, mono: true },
              {
                label: 'Latencia',
                value: pg?.latenciaMs != null ? `${pg.latenciaMs} ms` : '—',
              },
            ]}
          />
          <ConnectionCard
            title="Neo4j"
            engine="neo4j"
            status={neo}
            fields={[
              { label: 'Dirección (Address)', value: neo?.address, mono: true },
              { label: 'Edición', value: neo?.edicion },
              { label: 'Versión', value: neo?.version },
              { label: 'Usuario conectado', value: neo?.usuario, mono: true },
              {
                label: 'Latencia',
                value: neo?.latenciaMs != null ? `${neo.latenciaMs} ms` : '—',
              },
            ]}
          />
        </div>
      ) : null}
    </div>
  );
}
