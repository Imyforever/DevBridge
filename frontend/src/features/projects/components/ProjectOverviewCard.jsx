// Tarjeta principal de detalles, presupuesto, habilidades y acciones del proyecto.
import { projectsApi } from '../../../services/projectsApi.js';
import { money, date } from '../../../shared/lib/format.js';
import { Stars } from '../../../shared/ui/index.js';
import { ProjectRateBox } from './ProjectRateBox.jsx';

export function ProjectOverviewCard({
  p,
  user,
  config,
  busy,
  onModal,
  onPay,
  onDelete,
  onReject,
  onAct,
  onReload,
}) {
  const phase = p.phase.key;
  const mine = user.role === 'DEVELOPER' && p.developer?.id === user.id;

  return (
    <div className="card stack">
      <h2>Detalles</h2>
      <p className="prewrap">{p.description}</p>
      {p.specs && (
        <>
          <h3>Indicaciones para el proyecto</h3>
          <p className="prewrap">{p.specs}</p>
        </>
      )}

      <table>
        <tbody>
          {p.budget != null && (
            <tr>
              <th>Presupuesto</th>
              <td className="tabular">{money(p.budget)}</td>
            </tr>
          )}
          {p.commissionRate != null && (
            <tr>
              <th>Ganancia de la agencia</th>
              <td className="tabular">
                {Math.round(p.commissionRate * 100)}% ({money(p.budget - p.netPay)})
              </td>
            </tr>
          )}
          {p.netPay != null && (
            <tr>
              <th>Pago al programador</th>
              <td>
                <span className="bounty-tag">{money(p.netPay)}</span>
              </td>
            </tr>
          )}
          <tr>
            <th>Fecha límite</th>
            <td className="tabular">{date(p.deadline)}</td>
          </tr>
          <tr>
            <th>Programador</th>
            <td>
              {p.developer ? (
                <>
                  {p.developer.name} <Stars value={p.developer.rating} size={13} />
                </>
              ) : (
                'Sin asignar'
              )}
            </td>
          </tr>
          {phase === 'ENTREGADO' && user.role !== 'DEVELOPER' && (
            <tr>
              <th>Pago del cliente</th>
              <td>{p.paid ? `Pagado el ${date(p.paidAt ?? p.payments?.find((x) => x.payment?.paidAt)?.payment.paidAt)}` : 'Pendiente'}</td>
            </tr>
          )}
        </tbody>
      </table>

      <div>
        {p.skills.map((s) => (
          <span key={s.name} className="chip">
            {s.name} · nivel {s.minLevel}+
          </span>
        ))}
      </div>

      <div className="row">
        {user.role === 'CLIENT' && phase === 'SOLICITUD' && (
          <>
            <button type="button" onClick={() => onModal('edit')}>
              Editar
            </button>
            <button
              type="button"
              className="btn-danger"
              onClick={() =>
                onDelete('¿Quieres eliminar esta solicitud? No se puede deshacer.', '/client')
              }
            >
              Eliminar
            </button>
          </>
        )}
        {user.role === 'CLIENT' && phase === 'ENTREGADO' && !p.paid && (
          <button type="button" className="btn-success" disabled={busy} onClick={onPay}>
            {config.payments === 'stripe' ? 'Pagar con tarjeta' : 'Registrar pago'} ·{' '}
            {money(p.budget)}
          </button>
        )}
        {user.role === 'CLIENT' && phase !== 'CANCELADO' && (
          <button type="button" onClick={() => onModal('ticket')}>
            Reportar un problema
          </button>
        )}
        {user.role === 'DEVELOPER' && phase === 'PUBLICADO' && !p.developer && (
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={() => onAct(() => projectsApi.claim(p.id), '¡Proyecto reclamado!')}
          >
            Reclamar proyecto
          </button>
        )}
        {mine && phase === 'DESARROLLO' && (
          <button type="button" className="btn-primary" onClick={() => onModal('deliver')}>
            Subir archivos entregados
          </button>
        )}
        {user.role === 'ADMIN' && phase === 'SOLICITUD' && (
          <>
            <button type="button" className="btn-primary" onClick={() => onModal('approve')}>
              Aprobar y publicar
            </button>
            <button type="button" className="btn-danger" onClick={onReject}>
              Rechazar
            </button>
          </>
        )}
        {user.role === 'ADMIN' && phase === 'PUBLICADO' && (
          <button type="button" onClick={() => onModal('assign')}>
            Sugerir programador
          </button>
        )}
        {user.role === 'ADMIN' && (
          <button
            type="button"
            className="btn-danger"
            onClick={() =>
              onDelete('Se eliminarán el proyecto, sus reportes y archivos entregados.', '/admin')
            }
          >
            Eliminar
          </button>
        )}
      </div>

      {user.role === 'CLIENT' && phase === 'ENTREGADO' && p.developer && (
        <ProjectRateBox p={p} onDone={onReload} />
      )}
      {p.rating && user.role !== 'CLIENT' && (
        <div className="review">
          <Stars value={p.rating.score} size={14} /> {p.rating.comment}
        </div>
      )}
    </div>
  );
}
