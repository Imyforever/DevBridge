// Tarjeta de calificaciones y reseñas recibidas por un programador.
import { useAuth } from '../../../context/AuthContext.jsx';
import { usersApi } from '../../../services/usersApi.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { Skeleton, Stars, EmptyState, ErrorState } from '../../../shared/ui/index.js';

export function DeveloperReviewsCard() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi(usersApi.reviewsPath());

  return (
    <div className="card">
      <h2>
        Mis <span className="hl-gold">calificaciones</span>
      </h2>
      <div className="row" style={{ marginBottom: '0.75rem' }}>
        <Stars value={user.rating} />
        <strong className="tabular">{user.rating ?? '—'}</strong>
        <span className="muted small tabular">({user.ratingCount ?? 0} reseñas)</span>
      </div>
      {loading && !data ? (
        <Skeleton />
      ) : error && !data ? (
        <ErrorState
          title="No pudimos cargar tus calificaciones"
          message={error}
          onRetry={reload}
        />
      ) : data?.length ? (
        data.map((r, i) => (
          <div key={i} className="review">
            <Stars value={r.score} size={14} /> <strong>{r.project}</strong>{' '}
            <span className="muted small">· {r.company}</span>
            {r.comment && (
              <p className="small" style={{ marginTop: '0.25rem', marginBottom: 0 }}>
                {r.comment}
              </p>
            )}
          </div>
        ))
      ) : (
        <EmptyState
          icon="Star"
          title="Todavía no tienes reseñas"
          description="Cuando entregues un proyecto y pase la revisión de calidad, el cliente podrá calificarte aquí."
        />
      )}
    </div>
  );
}
