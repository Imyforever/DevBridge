// Campana de notificaciones con AnimatedList y navegación SPA mediante enlaces opacos (/proyecto/:ref).
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { timeAgo } from '../lib/format.js';
import AnimatedList from '../reactbits/AnimatedList/AnimatedList.jsx';
import { Icon } from './Icon.jsx';

function resolveNotificationTarget(item) {
  const n = item?.notification ?? item ?? {};
  const ref = item?.ref || n?.ref || item?.project?.ref || n?.projectRef;
  if (ref) return `/proyecto/${ref}`;
  if (n?.link) return n.link.replace(/^\/projects\//, '/proyecto/');
  return null;
}

export function NotificationBell() {
  const { notifications, markRead } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const ref = useRef(null);

  useEffect(() => {
    const onDoc = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const items = notifications.items ?? [];

  const handleSelect = (entry) => {
    const n = entry?.notification ?? entry;
    if (n?.id) markRead(n.id);
    setOpen(false);
    const to = resolveNotificationTarget(entry);
    if (to) nav(to);
  };

  return (
    <div className="bell" ref={ref}>
      <button
        type="button"
        className="btn-icon"
        aria-label={`Notificaciones (${notifications.unread} sin leer)`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="Bell" size={20} />
        {notifications.unread > 0 && (
          <span className="dot">{notifications.unread > 9 ? '9+' : notifications.unread}</span>
        )}
      </button>

      {open && (
        <div className="bell-panel" role="menu">
          <div
            className="row between"
            style={{ padding: '0.7rem 0.9rem', borderBottom: '1px solid var(--line)' }}
          >
            <strong>Avisos recientes</strong>
            {notifications.unread > 0 && (
              <button type="button" className="btn-link" onClick={() => markRead()}>
                Marcar todo como leído
              </button>
            )}
          </div>

          {items.length ? (
            <div style={{ padding: '0.5rem' }}>
              <AnimatedList
                items={items.map((entry) => ({
                  ...entry,
                  id: (entry.notification ?? entry).id,
                }))}
                maxHeight={340}
                onItemSelect={handleSelect}
                renderItem={(entry) => {
                  const n = entry.notification ?? entry;
                  return (
                    <div style={{ width: '100%' }}>
                      <div style={{ fontWeight: n.read ? 400 : 700 }}>{n.text}</div>
                      <div className="muted small">{timeAgo(n.createdAt)}</div>
                    </div>
                  );
                }}
              />
            </div>
          ) : (
            <div className="empty small" style={{ padding: '1.25rem' }}>
              No tienes avisos nuevos
            </div>
          )}
        </div>
      )}
    </div>
  );
}
