// Estado de error consistente y accesible con botón de reintento opcional.
import { Icon } from './Icon.jsx';

export function ErrorState({
  title = 'No pudimos cargar la información',
  message,
  onRetry,
  retryLabel = 'Reintentar',
}) {
  return (
    <div className="empty error-state" role="alert" aria-live="polite">
      <span className="empty-icon error-icon">
        <Icon name="AlertTriangle" size={22} />
      </span>
      <strong>{title}</strong>
      {message && (
        <p className="muted" style={{ margin: 0, maxWidth: '46ch' }}>
          {message}
        </p>
      )}
      {onRetry && (
        <button type="button" className="btn-sm" onClick={onRetry} style={{ marginTop: '0.5rem' }}>
          <Icon name="RefreshCw" size={15} />
          <span>{retryLabel}</span>
        </button>
      )}
    </div>
  );
}
