// Tabla de proyectos del cliente con enlaces opacos (/proyecto/:ref) y PhaseStepper visual.
import { Link } from 'react-router-dom';
import { ProjectRow, Skeleton, EmptyState, ErrorState } from '../../../shared/ui/index.js';

export function ClientProjectList({ projects, loading, error, onRetry, onNewRequest }) {
  if (loading && !projects) {
    return (
      <div className="card">
        <Skeleton rows={4} />
      </div>
    );
  }

  if (error && !projects) {
    return (
      <div className="card">
        <ErrorState
          title="No pudimos cargar tus proyectos"
          message={error}
          onRetry={onRetry}
        />
      </div>
    );
  }

  if (!projects?.length) {
    return (
      <div className="card">
        <EmptyState
          icon="FolderKanban"
          title="Todavía no tienes proyectos"
          description="Cuéntanos tu idea, presupuesto y fecha para que nuestro equipo la revise y publique."
          action={
            <button type="button" className="btn-primary" onClick={onNewRequest}>
              Crear mi primera solicitud
            </button>
          }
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
              <th>Proyecto</th>
              <th>Etapa y avance</th>
              <th>Presupuesto</th>
              <th>Programador</th>
              <th className="td-actions">Acción</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((p) => (
              <ProjectRow
                key={p.id}
                p={p}
                extra={
                  <Link to={`/proyecto/${p.ref || p.id}`} className="btn btn-sm">
                    Ver detalle
                  </Link>
                }
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
