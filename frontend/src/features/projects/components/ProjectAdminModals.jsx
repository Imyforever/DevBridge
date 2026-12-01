// Modales de administración sobre un proyecto: publicar proyecto disponible y sugerir programador.
import { useState } from 'react';
import { projectsApi } from '../../../services/projectsApi.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { money } from '../../../shared/lib/format.js';
import { Modal, Skeleton, Stars, Badge, ErrorState } from '../../../shared/ui/index.js';
import CountUp from '../../../shared/reactbits/CountUp/CountUp.jsx';

export function ApproveModal({ p, busy, onClose, onSave }) {
  const [rate, setRate] = useState(25);
  const [specs, setSpecs] = useState(p.specs ?? '');
  const net = Math.round(p.budget * (1 - rate / 100));

  return (
    <Modal title="Aprobar y publicar" onClose={onClose}>
      <div className="field">
        <label htmlFor="rate">Ganancia de la agencia: {rate}%</label>
        <input
          id="rate"
          type="range"
          min="5"
          max="50"
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
        />
        <div className="grid grid-3 small" style={{ marginTop: '0.5rem' }}>
          <div className="card-inset tabular">
            Cliente paga
            <br />
            <strong>{money(p.budget)}</strong>
          </div>
          <div className="card-inset tabular">
            Programador recibe
            <br />
            <strong>{money(net)}</strong>
          </div>
          <div className="card-inset tabular">
            Ganancia de la agencia
            <br />
            <strong>{money(p.budget - net)}</strong>
          </div>
        </div>
      </div>
      <div className="field">
        <label htmlFor="specs">Indicaciones para el programador</label>
        <textarea
          id="specs"
          value={specs}
          onChange={(e) => setSpecs(e.target.value)}
        />
      </div>
      <button
        type="button"
        className="btn-primary"
        disabled={busy}
        onClick={() =>
          onSave({
            commissionRate: rate / 100,
            specs: specs || undefined,
            ...(p.version != null ? { version: p.version } : {}),
          })
        }
      >
        {busy ? 'Publicando…' : 'Publicar como proyecto disponible'}
      </button>
    </Modal>
  );
}

export function AssignModal({ id, busy, onClose, onSave }) {
  const { data, loading, error, reload } = useApi(projectsApi.matchesPath(id));
  return (
    <Modal title="Sugerir programador" onClose={onClose} size="lg">
      <p className="muted small">
        Ordenados por habilidades que coinciden, proyectos activos y calificación.
      </p>
      {loading && !data ? (
        <Skeleton rows={4} />
      ) : error && !data ? (
        <ErrorState
          title="No pudimos cargar los programadores sugeridos"
          message={error}
          onRetry={reload}
        />
      ) : data?.length ? (
        <div className="table-wrap">
          <table>
            <tbody>
              {data.map((m) => (
                <tr key={m.developer.id}>
                  <td>
                    <strong>{m.developer.name}</strong>{' '}
                    <Stars value={m.developer.rating} size={12} />{' '}
                    {!m.developer.available && <Badge>en pausa</Badge>}
                    <div style={{ marginTop: '0.25rem' }}>
                      {m.matched.map((s) => (
                        <span key={s} className="chip ok">
                          {s}
                        </span>
                      ))}
                      {m.missing.map((s) => (
                        <span key={s} className="chip miss">
                          {s}
                        </span>
                      ))}
                    </div>
                    <div className="muted small">{m.workload} proyecto(s) activos</div>
                  </td>
                  <td style={{ width: 110 }}>
                    <strong className="tabular">
                      <CountUp to={m.coverage} duration={0.6} />%
                    </strong>
                    <div className="progress">
                      <div style={{ width: `${m.coverage}%` }} />
                    </div>
                  </td>
                  <td className="td-actions">
                    <button
                      type="button"
                      className="btn-sm btn-primary"
                      disabled={busy}
                      onClick={() => onSave(m.developer.id)}
                    >
                      Asignar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">No hay programadores con esas habilidades en este momento.</p>
      )}
    </Modal>
  );
}
