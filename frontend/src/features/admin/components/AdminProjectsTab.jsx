// Pestaña de listado y filtrado de proyectos o solicitudes nuevas para administración.
import { useState } from 'react';
import { projectsApi } from '../../../services/projectsApi.js';
import { useLive } from '../../../context/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { usePaged } from '../../../shared/hooks/usePaged.jsx';
import { PHASE_MAP } from '../../../shared/lib/constants.js';
import { ProjectRow, Skeleton, EmptyState, ErrorState } from '../../../shared/ui/index.js';

const PHASE_FILTERS = ['SOLICITUD', 'PUBLICADO', 'DESARROLLO', 'QA', 'ENTREGADO', 'CANCELADO'];

export function AdminProjectsTab({ phase, empty = 'No hay proyectos registrados.' }) {
  const [filter, setFilter] = useState(phase ?? '');
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useApi(projectsApi.listPath(filter));

  useLive(['project:new', 'project:update'], () => reload());

  const filtered = (data ?? []).filter((p) =>
    `${p.title} ${p.client?.company ?? ''} ${p.client?.name ?? ''} ${p.developer?.name ?? ''}`
      .toLowerCase()
      .includes(q.toLowerCase())
  );
  const { slice, pager } = usePaged(filtered, 12);

  return (
    <div className="card">
      <div className="row" style={{ marginBottom: '0.9rem' }}>
        <input
          placeholder="Buscar por proyecto, cliente o programador…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Buscar proyectos"
          style={{ maxWidth: 360 }}
        />
        {!phase && (
          <div className="row">
            <label style={{ margin: 0 }} htmlFor="phf">
              Etapa:
            </label>
            <select
              id="phf"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              style={{ width: 'auto' }}
            >
              <option value="">Todas</option>
              {PHASE_FILTERS.map((p) => (
                <option key={p} value={p}>
                  {PHASE_MAP[p]?.name ?? p}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading && !data ? (
        <Skeleton rows={5} />
      ) : error && !data ? (
        <ErrorState
          title="No pudimos cargar los proyectos"
          message={error}
          onRetry={reload}
        />
      ) : slice.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Proyecto</th>
                <th>Etapa y avance</th>
                <th>Presupuesto</th>
                <th>Programador</th>
                <th className="td-actions">Reportes</th>
              </tr>
            </thead>
            <tbody>
              {slice.map((p) => (
                <ProjectRow key={p.id} p={p} extra={p.openTickets || '—'} />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState icon="Inbox" title={empty} />
      )}
      {pager}
    </div>
  );
}
