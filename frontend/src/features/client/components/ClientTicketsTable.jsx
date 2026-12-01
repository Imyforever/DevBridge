// Tabla de reportes de problemas enviados por el cliente con enlace opaco (/proyecto/:ref).
import { Link } from 'react-router-dom';
import { SeverityBadge, StatusBadge, EmptyState, ErrorState, Skeleton } from '../../../shared/ui/index.js';

export function ClientTicketsTable({ tickets, loading, error, onRetry }) {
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
          title="No pudimos cargar tus reportes"
          message={error}
          onRetry={onRetry}
        />
      </div>
    );
  }

  if (!tickets?.length) {
    return (
      <div className="card">
        <EmptyState
          icon="LifeBuoy"
          title="No has reportado problemas"
          description="Si algo falla o tienes dudas en un proyecto, puedes enviar un reporte desde su página de detalle."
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
              <th>Problema reportado</th>
              <th>Proyecto</th>
              <th>Urgencia</th>
              <th>Estado</th>
              <th className="td-actions">Acción</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map(({ ticket: t, project }) => (
              <tr key={t.id}>
                <td>
                  <strong>{t.title}</strong>
                </td>
                <td>{project.title}</td>
                <td>
                  <SeverityBadge value={t.severity} />
                </td>
                <td>
                  <StatusBadge value={t.status} />
                </td>
                <td className="td-actions">
                  <Link to={`/proyecto/${project.ref || project.id}`} className="btn btn-sm">
                    Ver proyecto
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
