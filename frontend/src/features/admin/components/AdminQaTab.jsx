// Pestaña de revisión de calidad de los archivos entregados por los programadores.
import { Link } from 'react-router-dom';
import { projectsApi } from '../../../services/projectsApi.js';
import { useAuth, useLive } from '../../../context/AuthContext.jsx';
import { confirm, promptText } from '../../../shared/lib/alerts.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { useAction } from '../../../shared/hooks/useAction.js';
import { money, date } from '../../../shared/lib/format.js';
import { ExternalLink, Skeleton, EmptyState, ErrorState } from '../../../shared/ui/index.js';

export function AdminQaTab() {
  const { notify } = useAuth();
  const { data, loading, error, reload } = useApi(projectsApi.pendingDeliverablesPath());
  const { busy, run } = useAction();

  useLive('project:update', () => reload());

  async function review(id, approved, version) {
    let feedback = '';
    if (approved) {
      const ok = await confirm({
        title: 'Aprobar archivos entregados',
        message: 'El proyecto pasará a entregado y el cliente podrá realizar el pago.',
        confirmLabel: 'Aprobar entrega',
      });
      if (!ok) return;
    } else {
      feedback = await promptText({
        title: 'Pedir cambios al programador',
        message: 'El proyecto regresará a desarrollo. Explica qué debe corregirse:',
        placeholder: 'Ajustes necesarios…',
        confirmLabel: 'Enviar a corrección',
        required: true,
        danger: true,
      });
      if (!feedback) return;
    }
    run(async () => {
      await projectsApi.reviewDeliverable(id, approved, feedback, version);
      notify(approved ? 'Proyecto entregado al cliente' : 'Se pidieron cambios al programador', 'success');
      reload();
    });
  }

  return (
    <div className="card">
      {loading && !data ? (
        <Skeleton rows={3} />
      ) : error && !data ? (
        <ErrorState
          title="No pudimos cargar las entregas por revisar"
          message={error}
          onRetry={reload}
        />
      ) : data?.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Proyecto</th>
                <th>Archivos entregados</th>
                <th>Programador</th>
                <th className="td-actions">Revisión de calidad</th>
              </tr>
            </thead>
            <tbody>
              {data.map(({ deliverable: d, developer, project }) => (
                <tr key={d.id}>
                  <td>
                    <Link to={`/proyecto/${project.ref || project.id}`}>
                      <strong>{project.title}</strong>
                    </Link>
                    <div className="muted small tabular">Pago: {money(project.netPay)}</div>
                  </td>
                  <td>
                    <ExternalLink href={d.url} />
                    <div className="muted small">{d.notes}</div>
                  </td>
                  <td>
                    {developer.name}
                    <div className="muted small">{date(d.createdAt)}</div>
                  </td>
                  <td className="td-actions">
                    <div className="row end">
                      <button
                        type="button"
                        className="btn-sm btn-success"
                        disabled={busy}
                        onClick={() => review(d.id, true, project.version)}
                      >
                        Aprobar
                      </button>
                      <button
                        type="button"
                        className="btn-sm btn-danger"
                        disabled={busy}
                        onClick={() => review(d.id, false, project.version)}
                      >
                        Pedir cambios
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon="ShieldCheck"
          title="No hay archivos entregados por revisar"
          description="Cuando un programador suba sus archivos entregados, podrás revisarlos y aprobarlos aquí."
        />
      )}
    </div>
  );
}
