// Pestaña de gestión y seguimiento de reportes de problemas.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ticketsApi } from '../../../services/ticketsApi.js';
import { useLive } from '../../../context/AuthContext.jsx';
import { confirm } from '../../../shared/lib/alerts.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { useAction } from '../../../shared/hooks/useAction.js';
import { usePaged } from '../../../shared/hooks/usePaged.jsx';
import {
  ExternalLink,
  Modal,
  SeverityBadge,
  StatusBadge,
  Skeleton,
  EmptyState,
  ErrorState,
} from '../../../shared/ui/index.js';

export function AdminTicketsTab() {
  const { data, loading, error, reload } = useApi(ticketsApi.listPath());
  const [trace, setTrace] = useState(null);
  const [status, setStatus] = useState('');
  const { busy, run } = useAction();

  useLive(['ticket:new', 'ticket:update'], () => reload());

  const filtered = (data ?? []).filter(({ ticket: t }) => !status || t.status === status);
  const { slice, pager } = usePaged(filtered, 12);

  return (
    <div className="card">
      <div className="row" style={{ marginBottom: '0.85rem' }}>
        <label style={{ margin: 0 }} htmlFor="tsf">
          Estado:
        </label>
        <select
          id="tsf"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          style={{ width: 'auto' }}
        >
          <option value="">Todos</option>
          <option value="ABIERTO">Abierto</option>
          <option value="EN_PROCESO">En proceso</option>
          <option value="RESUELTO">Resuelto</option>
        </select>
      </div>

      {loading && !data ? (
        <Skeleton rows={4} />
      ) : error && !data ? (
        <ErrorState
          title="No pudimos cargar los reportes"
          message={error}
          onRetry={reload}
        />
      ) : slice.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Problema reportado</th>
                <th>Proyecto</th>
                <th>Urgencia</th>
                <th>Estado</th>
                <th className="td-actions">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {slice.map(({ ticket: t, project, raisedIn, client, developer }) => (
                <tr key={t.id}>
                  <td>
                    <strong>{t.title}</strong>
                    <div className="muted small">
                      {client} · surgió en {raisedIn.name}
                    </div>
                  </td>
                  <td>
                    <Link to={`/proyecto/${project.ref || project.id}`}>{project.title}</Link>
                    <div className="muted small">{developer ?? 'Sin programador'}</div>
                  </td>
                  <td>
                    <SeverityBadge value={t.severity} />
                  </td>
                  <td>
                    <select
                      value={t.status}
                      disabled={busy}
                      aria-label={`Estado de ${t.title}`}
                      style={{ width: 'auto' }}
                      onChange={(e) =>
                        run(async () => {
                          await ticketsApi.updateStatus(t.id, e.target.value);
                          reload();
                        })
                      }
                    >
                      <option value="ABIERTO">Abierto</option>
                      <option value="EN_PROCESO">En proceso</option>
                      <option value="RESUELTO">Resuelto</option>
                    </select>
                  </td>
                  <td className="td-actions">
                    <div className="row end">
                      <button
                        type="button"
                        className="btn-sm"
                        disabled={busy}
                        onClick={() => run(async () => setTrace(await ticketsApi.trace(t.id)))}
                      >
                        Ver origen
                      </button>
                      <button
                        type="button"
                        className="btn-sm btn-danger"
                        disabled={busy}
                        onClick={async () => {
                          const ok = await confirm({
                            title: 'Eliminar reporte',
                            message: `¿Quieres eliminar "${t.title}"?`,
                            confirmLabel: 'Eliminar',
                            danger: true,
                          });
                          if (ok) {
                            run(async () => {
                              await ticketsApi.remove(t.id);
                              reload();
                            });
                          }
                        }}
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState icon="LifeBuoy" title="No hay reportes de problemas" />
      )}
      {pager}

      {trace && (
        <Modal title="Origen del problema" onClose={() => setTrace(null)}>
          <p className="muted small">
            Camino: Reporte → Etapa donde surgió → Proyecto → Programador → Archivos entregados
          </p>
          <div className="steps" style={{ marginBottom: '1rem' }}>
            <span>{trace.ticket.title}</span>
            <span>{trace.raisedIn.name}</span>
            <span>{trace.project.title}</span>
            <span className="current">{trace.developer?.name ?? 'Sin programador'}</span>
          </div>
          <p>
            <strong>Cliente:</strong> {trace.client.name}
          </p>
          <p>
            <strong>Archivos entregados relacionados:</strong>
          </p>
          {trace.deliverables.length ? (
            trace.deliverables.map((d, i) => (
              <div key={i} className="small" style={{ marginBottom: '0.35rem' }}>
                <ExternalLink href={d.url} /> · <StatusBadge value={d.status} />
              </div>
            ))
          ) : (
            <p className="muted">Ninguno</p>
          )}
        </Modal>
      )}
    </div>
  );
}
