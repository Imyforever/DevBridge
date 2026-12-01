// Pestaña de administración del catálogo de habilidades y sus relaciones.
import { useState } from 'react';
import { usersApi } from '../../../services/usersApi.js';
import { confirm, success } from '../../../shared/lib/alerts.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { useAction } from '../../../shared/hooks/useAction.js';
import { EmptyState, ErrorState, Skeleton } from '../../../shared/ui/index.js';
import CountUp from '../../../shared/reactbits/CountUp/CountUp.jsx';

export function AdminSkillsTab() {
  const { data, loading, error, reload } = useApi(usersApi.skillsPath());
  const [f, setF] = useState({ name: '', category: '', related: '' });
  const { busy, run } = useAction();

  function save(e) {
    e.preventDefault();
    run(async () => {
      await usersApi.saveSkill({
        name: f.name.trim(),
        category: f.category.trim(),
        related: f.related
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setF({ name: '', category: '', related: '' });
      reload();
      await success('Habilidad guardada');
    });
  }

  return (
    <div className="grid grid-2">
      <form className="card" onSubmit={save}>
        <h2>Agregar o actualizar habilidad</h2>
        <div className="field">
          <label htmlFor="sk-name">Nombre</label>
          <input
            id="sk-name"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="sk-cat">Categoría</label>
          <input
            id="sk-cat"
            value={f.category}
            onChange={(e) => setF({ ...f, category: e.target.value })}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="sk-rel">Habilidades afines (separadas por coma)</label>
          <input
            id="sk-rel"
            value={f.related}
            onChange={(e) => setF({ ...f, related: e.target.value })}
            placeholder="React, Node.js"
          />
        </div>
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </form>

      <div className="card">
        {loading && !data ? (
          <Skeleton rows={4} />
        ) : error && !data ? (
          <ErrorState
            title="No pudimos cargar las habilidades"
            message={error}
            onRetry={reload}
          />
        ) : data?.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Habilidad</th>
                  <th>Afines</th>
                  <th>Programadores</th>
                  <th className="td-actions">Acción</th>
                </tr>
              </thead>
              <tbody>
                {data.map(({ skill: s, related, developers }) => (
                  <tr key={s.name}>
                    <td>
                      <strong>{s.name}</strong>
                      <div className="muted small">{s.category}</div>
                    </td>
                    <td>
                      {related.map((r) => (
                        <span key={r} className="chip">
                          {r}
                        </span>
                      ))}
                    </td>
                    <td className="tabular">
                      <CountUp to={developers} duration={0.6} />
                    </td>
                    <td className="td-actions">
                      <button
                        type="button"
                        className="btn-sm btn-danger"
                        disabled={busy}
                        onClick={async () => {
                          const ok = await confirm({
                            title: 'Eliminar habilidad',
                            message: `Se quitará "${s.name}" de todos los perfiles y proyectos.`,
                            confirmLabel: 'Eliminar',
                            danger: true,
                          });
                          if (ok) {
                            run(async () => {
                              await usersApi.removeSkill(s.name);
                              reload();
                            });
                          }
                        }}
                      >
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="Cpu" title="No hay habilidades registradas" />
        )}
      </div>
    </div>
  );
}
