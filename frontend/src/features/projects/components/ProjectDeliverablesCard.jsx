// Tarjeta de archivos entregados al proyecto con estado de revisión de calidad.
import { dateTime } from '../../../shared/lib/format.js';
import { ExternalLink, StatusBadge } from '../../../shared/ui/index.js';

export function ProjectDeliverablesCard({ deliverables }) {
  return (
    <div className="card">
      <h2>Archivos entregados</h2>
      {deliverables?.length ? (
        deliverables.map(({ deliverable: d, developer }) => (
          <div key={d.id} className="card-inset" style={{ marginTop: '0.5rem' }}>
            <div className="row between">
              <ExternalLink href={d.url} />
              <StatusBadge value={d.status} />
            </div>
            <div className="muted small" style={{ marginTop: '0.25rem' }}>
              {developer} · {dateTime(d.createdAt)}
              {d.feedback ? ` · Comentario: ${d.feedback}` : ''}
            </div>
          </div>
        ))
      ) : (
        <p className="muted" style={{ marginBottom: 0 }}>
          Todavía no hay archivos entregados.
        </p>
      )}
    </div>
  );
}
