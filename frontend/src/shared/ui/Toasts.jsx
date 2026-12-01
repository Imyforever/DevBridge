// Avisos flotantes (toasts) en la esquina inferior derecha.
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { Icon } from './Icon.jsx';

export function Toasts() {
  const { toasts, dismiss } = useAuth();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          <span>{t.text}</span>
          {t.action && (
            <Link to={t.action.to} onClick={() => dismiss(t.id)}>
              {t.action.label}
            </Link>
          )}
          <button
            type="button"
            className="toast-x"
            onClick={() => dismiss(t.id)}
            aria-label="Cerrar aviso"
          >
            <Icon name="X" size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
