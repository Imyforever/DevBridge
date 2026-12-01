// Tarjeta de historial cronológico de etapas y pagos de un proyecto.
import { money, dateTime } from '../../../shared/lib/format.js';
import { StatusBadge } from '../../../shared/ui/index.js';

export function ProjectTimelineCard({ p }) {
  return (
    <div className="card">
      <h2>Avance del proyecto</h2>
      <ul className="timeline">
        {p.timeline.map((t, i) => (
          <li key={i}>
            <strong>{t.phaseName?.replace(/\s*\(bounty\)/i, '')}</strong>
            <div className="muted small tabular">
              {dateTime(t.at)} · {t.by ?? 'sistema'}
            </div>
            {t.note && <div className="small">{t.note}</div>}
          </li>
        ))}
      </ul>
      {p.remainingPhases.length > 1 && (
        <p className="muted small">
          Faltan {p.remainingPhases.length - 1} etapa(s) para terminar.
        </p>
      )}
      {p.payments?.length > 0 && (
        <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--line)' }}>
          <h3>Pagos</h3>
          {p.payments.map(({ payment: pay }, i) => (
            <div key={i} className="small tabular" style={{ marginBottom: '0.35rem' }}>
              {money(pay.amount)} · {pay.provider} · <StatusBadge value={pay.status} />{' '}
              {dateTime(pay.paidAt ?? pay.createdAt)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
