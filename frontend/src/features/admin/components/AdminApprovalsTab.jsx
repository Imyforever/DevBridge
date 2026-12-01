// Sección "Programadores por aprobar" con AnimatedList, descarga de CV y confirmación SweetAlert2.
import { adminApi } from '../../../services/adminApi.js';
import { usersApi } from '../../../services/usersApi.js';
import { confirm, promptText, success } from '../../../shared/lib/alerts.js';
import { date } from '../../../shared/lib/format.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { useAction } from '../../../shared/hooks/useAction.js';
import AnimatedList from '../../../shared/reactbits/AnimatedList/AnimatedList.jsx';
import { Badge, EmptyState, ErrorState, Icon, Skeleton } from '../../../shared/ui/index.js';

function normalizeDev(entry) {
  const u = entry?.user ?? entry ?? {};
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    createdAt: u.createdAt,
    bio: u.bio,
    hasCv: Boolean(u.hasCv ?? entry?.hasCv),
    cvName: u.cvName ?? entry?.cvName,
    skills: entry?.skills ?? u.skills ?? [],
  };
}

export function AdminApprovalsTab() {
  const { data, loading, error, reload } = useApi(adminApi.pendingDevelopersPath());
  const { busy, run } = useAction();

  const list = (data ?? []).map(normalizeDev);

  async function handleApprove(dev, e) {
    e.stopPropagation();
    const ok = await confirm({
      title: 'Aprobar programador',
      message: `¿Dar acceso a ${dev.name} para tomar proyectos disponibles?`,
      confirmLabel: 'Aprobar',
    });
    if (!ok) return;
    run(async () => {
      await adminApi.approveDeveloper(dev.id);
      await success('Programador aprobado', `${dev.name} ya puede usar la bolsa de proyectos.`);
      reload();
    });
  }

  async function handleReject(dev, e) {
    e.stopPropagation();
    const reason = await promptText({
      title: 'Rechazar solicitud',
      message: `Puedes escribir un motivo opcional para ${dev.name}.`,
      placeholder: 'Motivo (opcional)',
      confirmLabel: 'Rechazar',
      required: false,
      danger: true,
    });
    if (reason === null) return;
    run(async () => {
      await adminApi.rejectDeveloper(dev.id, reason);
      await success('Programador rechazado');
      reload();
    });
  }

  return (
    <section className="card stack" aria-labelledby="aprobaciones-heading">
      <div className="row between">
        <div>
          <h2 id="aprobaciones-heading" style={{ margin: 0 }}>
            Programadores por <span className="hl-gold">aprobar</span> ({list.length})
          </h2>
          <p className="muted small" style={{ margin: 0 }}>
            Revisa su experiencia, habilidades y currículum en PDF antes de darles acceso.
          </p>
        </div>
        <button type="button" className="btn-sm" onClick={reload}>
          <Icon name="RefreshCw" size={14} />
          <span>Actualizar</span>
        </button>
      </div>

      {loading && !data ? (
        <Skeleton rows={3} />
      ) : error && !data ? (
        <ErrorState
          title="No pudimos cargar las aprobaciones"
          message={error}
          onRetry={reload}
        />
      ) : list.length ? (
        <AnimatedList
          items={list}
          maxHeight={460}
          selectOnHover={false}
          renderItem={(dev) => (
            <div className="approval-row">
              <div className="approval-info">
                <div className="row">
                  <strong>{dev.name}</strong>
                  <span className="muted small">{dev.email}</span>
                  {dev.createdAt && <span className="muted small">· {date(dev.createdAt)}</span>}
                </div>
                {dev.bio && <div className="small">{dev.bio}</div>}
                <div>
                  {dev.skills.length ? (
                    dev.skills.map((s) => {
                      const label = typeof s === 'string' ? s : `${s.name} ${s.level ?? ''}`.trim();
                      return (
                        <span key={label} className="chip">
                          {label}
                        </span>
                      );
                    })
                  ) : (
                    <span className="muted small">Sin habilidades registradas</span>
                  )}
                </div>
              </div>

              <div className="row">
                {dev.hasCv ? (
                  <button
                    type="button"
                    className="btn-sm"
                    disabled={busy}
                    onClick={(e) => {
                      e.stopPropagation();
                      run(() => usersApi.downloadCv(dev.id, dev.cvName || `${dev.name}-cv.pdf`));
                    }}
                  >
                    <Icon name="Download" size={15} />
                    <span>Descargar CV</span>
                  </button>
                ) : (
                  <Badge>Sin CV</Badge>
                )}
                <button
                  type="button"
                  className="btn-sm btn-success"
                  disabled={busy}
                  onClick={(e) => handleApprove(dev, e)}
                >
                  Aprobar
                </button>
                <button
                  type="button"
                  className="btn-sm btn-danger"
                  disabled={busy}
                  onClick={(e) => handleReject(dev, e)}
                >
                  Rechazar
                </button>
              </div>
            </div>
          )}
        />
      ) : (
        <EmptyState
          icon="UserCheck"
          title="No hay programadores esperando aprobación"
          description="Cuando un nuevo programador se registre, aparecerá aquí para que revises su perfil y CV."
        />
      )}
    </section>
  );
}
