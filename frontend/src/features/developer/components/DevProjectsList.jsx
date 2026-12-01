// Tabla de proyectos reclamados o asignados al programador con enlaces opacos (/proyecto/:ref).
import { Link } from 'react-router-dom';
import { money } from '../../../shared/lib/format.js';
import { ProjectRow, EmptyState, ErrorState, Skeleton } from '../../../shared/ui/index.js';

export function DevProjectsList({ projects, loading, error, onRetry, onExploreBoard }) {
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
          icon="Code2"
          title="Aún no has reclamado proyectos"
          description="Explora la bolsa de proyectos disponibles y reclama uno acorde a tus habilidades."
          action={
            <button type="button" className="btn-primary" onClick={onExploreBoard}>
              Explorar bolsa de proyectos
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
              <th>Fase y avance</th>
              <th>Programador</th>
              <th className="td-actions">Tu pago</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((p) => (
              <ProjectRow
                key={p.id}
                p={p}
                showBudget={false}
                extra={
                  <div className="row end">
                    <strong className="tabular">{money(p.netPay)}</strong>
                    <Link to={`/proyecto/${p.ref || p.id}`} className="btn btn-sm">
                      Abrir
                    </Link>
                  </div>
                }
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
