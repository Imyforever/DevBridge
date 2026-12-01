// Tabla de tickets asignados a proyectos del programador con enlace opaco (/proyecto/:ref).
import { Link } from 'react-router-dom';
import { ticketsApi } from '../../../services/ticketsApi.js';
import { SeverityBadge, EmptyState, ErrorState, Skeleton } from '../../../shared/ui/index.js';

export function DevTicketsTable({ tickets, loading, error, busy, run, onReload }) {
  if (loading && !tickets) {
    return (
      <div className="card">
        <Skeleton rows={4} />
      </div>
    );
  }

  if (error && !tickets) {
    return (
      <div className="card">
        <ErrorState
          title="No pudimos cargar tus tickets"
          message={error}
          onRetry={onReload}
        />
      </div>
    );
  }

  if (!tickets?.length) {
    return (
      <div className="card">
        <EmptyState
          icon="LifeBuoy"
          title="No tienes tickets en tus proyectos"
          description="Cuando un cliente o el equipo de QA reporte una incidencia en tus proyectos, aparecerá aquí."
        />
      </div>
    );
  }

  return (
    <div className="card">
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Ticket</th>
              <th>Proyecto</th>
              <th>Severidad</th>
              <th className="td-actions">Estado</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map(({ ticket: t, project }) => (
              <tr key={t.id}>
                <td>
                  <strong>{t.title}</strong>
                </td>
                <td>
                  <Link to={`/proyecto/${project.ref || project.id}`}>{project.title}</Link>
                </td>
                <td>
                  <SeverityBadge value={t.severity} />
                </td>
                <td className="td-actions">
                  <select
                    value={t.status}
                    disabled={busy}
                    aria-label={`Estado del ticket ${t.title}`}
                    style={{ width: 'auto' }}
                    onChange={(e) =>
                      run(async () => {
                        await ticketsApi.updateStatus(t.id, e.target.value);
                        onReload();
                      })
                    }
                  >
                    <option value="ABIERTO">ABIERTO</option>
                    <option value="EN_PROCESO">EN_PROCESO</option>
                    <option value="RESUELTO">RESUELTO</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
