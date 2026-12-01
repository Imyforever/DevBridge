// Pestaña de historial de actividad del sistema (PostgreSQL).
import { useState } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { usePaged } from '../../../shared/hooks/usePaged.jsx';
import { AUDIT_LABELS } from '../../../shared/lib/constants.js';
import { dateTime } from '../../../shared/lib/format.js';
import { Badge, DbBadge, Skeleton, EmptyState, ErrorState } from '../../../shared/ui/index.js';

export function AdminAuditTab() {
  const [action, setAction] = useState('');
  const { data, loading, error, reload } = useApi(adminApi.auditPath(action));
  const { slice, pager } = usePaged(data, 20);

  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: '0.8rem' }}>
        <div className="row">
          <DbBadge engine="postgresql" />
          <label style={{ margin: 0 }} htmlFor="auf">
            Actividad:
          </label>
          <select
            id="auf"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            style={{ width: 'auto' }}
          >
            <option value="">Todas</option>
            {Object.entries(AUDIT_LABELS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="btn-sm" onClick={reload}>
          Actualizar
        </button>
      </div>
      <p className="muted small">
        Historial de las últimas 200 actividades importantes en la plataforma.
      </p>

      {loading && !data ? (
        <Skeleton rows={5} />
      ) : error && !data ? (
        <ErrorState
          title="No pudimos cargar el historial"
          message={error}
          onRetry={reload}
        />
      ) : slice.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Actividad</th>
                <th>Quién</th>
                <th>Elemento</th>
                <th>Detalle</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {slice.map(({ event: e }) => (
                <tr key={e.id}>
                  <td className="small tabular">{dateTime(e.at)}</td>
                  <td>
                    <Badge>{AUDIT_LABELS[e.action] ?? e.action}</Badge>
                  </td>
                  <td>{e.actor}</td>
                  <td className="small">{e.target}</td>
                  <td className="small">{e.detail}</td>
                  <td className="small tabular">{e.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState icon="FileCheck2" title="No hay actividades registradas" />
      )}
      {pager}
    </div>
  );
}
