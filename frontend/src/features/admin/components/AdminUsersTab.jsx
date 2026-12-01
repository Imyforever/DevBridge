// Pestaña de administración de usuarios (clientes, programadores y administradores).
import { useState } from 'react';
import { usersApi } from '../../../services/usersApi.js';
import { confirm } from '../../../shared/lib/alerts.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { useAction } from '../../../shared/hooks/useAction.js';
import { usePaged } from '../../../shared/hooks/usePaged.jsx';
import { ROLE_NAME } from '../../../shared/lib/constants.js';
import { Badge, StatusBadge, Icon, Skeleton, EmptyState, ErrorState } from '../../../shared/ui/index.js';
import CountUp from '../../../shared/reactbits/CountUp/CountUp.jsx';

export function AdminUsersTab() {
  const [role, setRole] = useState('');
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useApi(usersApi.listPath(role));
  const { busy, run } = useAction();

  const filtered = (data ?? []).filter(({ user: u }) =>
    `${u.name} ${u.email} ${u.company ?? ''}`.toLowerCase().includes(q.toLowerCase())
  );
  const { slice, pager } = usePaged(filtered, 12);

  async function remove(u) {
    const ok = await confirm({
      title: 'Eliminar usuario',
      message: `Se eliminará a ${u.name} junto con sus reportes y archivos entregados. No se puede deshacer.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    run(async () => {
      await usersApi.removeUser(u.id);
      reload();
    });
  }

  const toggle = (u) =>
    run(async () => {
      await usersApi.updateUser(u.id, { available: !u.available });
      reload();
    });

  return (
    <div className="card">
      <div className="row" style={{ marginBottom: '0.85rem' }}>
        <input
          placeholder="Buscar por nombre, correo o empresa…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Buscar usuarios"
          style={{ maxWidth: 340 }}
        />
        <label style={{ margin: 0 }} htmlFor="urf">
          Tipo:
        </label>
        <select
          id="urf"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          style={{ width: 'auto' }}
        >
          <option value="">Todos</option>
          <option value="CLIENT">Clientes</option>
          <option value="DEVELOPER">Programadores</option>
          <option value="ADMIN">Administración</option>
        </select>
      </div>

      {loading && !data ? (
        <Skeleton rows={5} />
      ) : error && !data ? (
        <ErrorState
          title="No pudimos cargar los usuarios"
          message={error}
          onRetry={reload}
        />
      ) : slice.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Persona</th>
                <th>Tipo</th>
                <th>Habilidades</th>
                <th>Proyectos</th>
                <th className="td-actions">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {slice.map(({ user: u, skills, projects }) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.name}</strong>
                    <div className="muted small">
                      {u.email}
                      {u.company ? ` · ${u.company}` : ''}
                    </div>
                  </td>
                  <td>
                    <div className="row" style={{ gap: '0.35rem' }}>
                      <Badge>{ROLE_NAME[u.role] ?? u.role}</Badge>
                      {u.role === 'DEVELOPER' && u.status && u.status !== 'APPROVED' && (
                        <StatusBadge value={u.status} />
                      )}
                    </div>
                  </td>
                  <td>
                    {skills.map((s) => (
                      <span key={s.name} className="chip">
                        {s.name} {s.level}
                      </span>
                    ))}
                  </td>
                  <td className="tabular">
                    <CountUp to={projects} duration={0.6} />
                  </td>
                  <td className="td-actions">
                    <div className="row end">
                      {u.hasCv && (
                        <button
                          type="button"
                          className="btn-sm"
                          disabled={busy}
                          onClick={() =>
                            run(() => usersApi.downloadCv(u.id, `CV-${u.name}.pdf`))
                          }
                        >
                          <Icon name="Download" size={13} /> CV
                        </button>
                      )}
                      {u.role === 'DEVELOPER' && (
                        <button
                          type="button"
                          className="btn-sm"
                          disabled={busy}
                          onClick={() => toggle(u)}
                        >
                          {u.available ? 'Pausar' : 'Activar'}
                        </button>
                      )}
                      {u.role !== 'ADMIN' && (
                        <button
                          type="button"
                          className="btn-sm btn-danger"
                          disabled={busy}
                          onClick={() => remove(u)}
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState icon="Users" title="No hay usuarios que coincidan" />
      )}
      {pager}
    </div>
  );
}
