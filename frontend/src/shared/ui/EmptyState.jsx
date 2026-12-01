// Estado vacío que invita a actuar: icono + título + frase + botón opcional.
import { Icon } from './Icon.jsx';

export function EmptyState({ icon = 'FolderKanban', title, description, action, children }) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} size={22} />
      </span>
      <strong>{title}</strong>
      {description && <p className="muted" style={{ margin: 0, maxWidth: '42ch' }}>{description}</p>}
      {children && <div className="muted">{children}</div>}
      {action && <div style={{ marginTop: '0.5rem' }}>{action}</div>}
    </div>
  );
}
