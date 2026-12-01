// Panel de crecimiento profesional basado en consultas de grafo (shortestPath y filtrado colaborativo).
import { Link } from 'react-router-dom';
import { adminApi } from '../../../services/adminApi.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { money } from '../../../shared/lib/format.js';
import { ErrorState, Skeleton } from '../../../shared/ui/index.js';

export function DevGrowthPanel() {
  const gap = useApi(adminApi.skillGapPath());
  const collab = useApi(adminApi.collaborativePath());

  return (
    <div className="grid grid-2">
      <div className="card">
        <h2>¿Qué aprender para ganar más?</h2>
        <p className="muted small">
          Habilidades que no tienes y que piden los proyectos abiertos, con el camino más corto
          desde lo que ya sabes (shortestPath sobre RELATED_TO).
        </p>
        {gap.loading && !gap.data ? (
          <Skeleton rows={4} />
        ) : gap.error && !gap.data ? (
          <ErrorState
            title="No pudimos analizar tu brecha de habilidades"
            message={gap.error}
            onRetry={gap.reload}
          />
        ) : gap.data?.length ? (
          <div className="table-wrap">
            <table>
              <tbody>
                {gap.data.map((g) => (
                  <tr key={g.skill}>
                    <td>
                      <strong>{g.skill}</strong>
                      <div className="muted small tabular">
                        {g.projects} proyecto(s) · {money(g.value)} disponibles
                      </div>
                    </td>
                    <td>
                      {g.learningPath.length ? (
                        <div className="steps">
                          {g.learningPath.map((s, i) => (
                            <span
                              key={i}
                              className={i === g.learningPath.length - 1 ? 'current' : ''}
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="muted small">Sin relación cercana</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">Ya cubres todo lo que pide la bolsa actual.</p>
        )}
      </div>

      <div className="card">
        <h2>Recomendados por tu red</h2>
        <p className="muted small">
          Programadores con habilidades parecidas a las tuyas trabajaron con estas tecnologías
          (filtrado colaborativo).
        </p>
        {collab.loading && !collab.data ? (
          <Skeleton rows={4} />
        ) : collab.error && !collab.data ? (
          <ErrorState
            title="No pudimos cargar las recomendaciones"
            message={collab.error}
            onRetry={collab.reload}
          />
        ) : collab.data?.length ? (
          collab.data.map((c) => (
            <div key={c.project.id} className="card-inset" style={{ marginBottom: '0.65rem' }}>
              <div className="row between">
                <Link to={`/proyecto/${c.project.ref || c.project.id}`}>
                  <strong>{c.project.title}</strong>
                </Link>
                <span className="bounty-tag">{money(c.project.netPay)}</span>
              </div>
              <div style={{ marginTop: '0.35rem' }}>
                {c.viaSkills.map((s) => (
                  <span key={s} className="chip">
                    {s}
                  </span>
                ))}
              </div>
              <div className="muted small">
                Porque {c.peers.join(', ')} trabajaron con estas tecnologías
              </div>
            </div>
          ))
        ) : (
          <p className="muted">Sin recomendaciones por ahora.</p>
        )}
      </div>
    </div>
  );
}
