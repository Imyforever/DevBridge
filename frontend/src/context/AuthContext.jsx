// Contexto de sesión del usuario, eventos en tiempo real (SSE) y cola de avisos.
import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { setAccessToken, refreshSession, onSessionLost, subscribe } from '../services/http.js';
import { authApi } from '../services/authApi.js';
import { showError } from '../shared/lib/alerts.js';

const AuthContext = createContext(null);

const LIVE_EVENTS = [
  'bounty:new',
  'project:new',
  'project:update',
  'project:assigned',
  'project:paid',
  'ticket:new',
  'ticket:update',
  'message:new',
  'rating:new',
  'user:approved',
  'user:rejected',
  'developer:approved',
  'developer:rejected',
  'withdrawal:requested',
  'withdrawal:approved',
  'withdrawal:rejected',
  'payment:refunded',
];
const SILENT_EVENTS = ['bounty:claimed'];

// Bus de eventos: una sola conexión SSE por pestaña
const bus = new Map();

export function useLive(events, fn) {
  const ref = useRef(fn);
  ref.current = fn;
  const key = [].concat(events).join(',');

  useEffect(() => {
    const handler = (d) => ref.current(d);
    const list = key.split(',');
    for (const ev of list) {
      if (!bus.has(ev)) bus.set(ev, new Set());
      bus.get(ev).add(handler);
    }
    return () => list.forEach((ev) => bus.get(ev)?.delete(handler));
  }, [key]);
}

const emit = (ev, d) => bus.get(ev)?.forEach((h) => h(d));

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState([]);
  const [notifications, setNotifications] = useState({ items: [], unread: 0 });
  const [config, setConfig] = useState({ payments: 'demo' });

  const notify = useCallback((text, kind = 'info', action) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-3), { id, text, kind, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
  }, []);

  const dismiss = useCallback((id) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  const loadMe = useCallback(async () => setUser(await authApi.getMe()), []);
  const loadNotifications = useCallback(async () => {
    try {
      setNotifications(await authApi.getNotifications());
    } catch {
      /* sin sesión activa */
    }
  }, []);

  useEffect(() => {
    authApi.getConfig().then(setConfig).catch(() => {});
    refreshSession()
      .then(loadMe)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
    return onSessionLost(() => {
      setUser(null);
      showError({ code: 'UNAUTHORIZED', message: 'Tu sesión terminó. Inicia sesión de nuevo.' });
    });
  }, [loadMe]);

  useEffect(() => {
    if (!user) return undefined;
    loadNotifications();
    const handlers = {};
    for (const ev of SILENT_EVENTS) handlers[ev] = (d) => emit(ev, d);
    for (const ev of LIVE_EVENTS) {
      handlers[ev] = (d) => {
        emit(ev, d);
        if (ev.includes('approved') || ev.includes('rejected')) loadMe().catch(() => {});
        if (!d.text) return;
        const kind = ev === 'bounty:new' ? 'bounty' : ev === 'project:paid' ? 'success' : 'info';
        const ref = d.ref || d.project?.ref || d.projectRef;
        const link = ref ? `/proyecto/${ref}` : d.link?.replace(/^\/projects\//, '/proyecto/');
        notify(d.text, kind, link ? { to: link, label: 'Ver' } : undefined);
        loadNotifications();
      };
    }
    return subscribe(handlers);
  }, [user?.id, user?.role, notify, loadNotifications, loadMe]);

  async function login(email, password) {
    const { accessToken } = await authApi.login(email, password);
    setAccessToken(accessToken);
    await loadMe();
  }

  async function register(data) {
    const { accessToken } = await authApi.register(data);
    setAccessToken(accessToken);
    await loadMe();
  }

  async function switchRole(role) {
    const { accessToken } = await authApi.switchRole(role);
    setAccessToken(accessToken);
    await loadMe();
  }

  async function logout() {
    await authApi.logout().catch(() => {});
    setAccessToken(null);
    setUser(null);
  }

  async function markRead(id = null) {
    await authApi.markNotificationsRead(id);
    loadNotifications();
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        switchRole,
        refresh: loadMe,
        notify,
        toasts,
        dismiss,
        notifications,
        markRead,
        config,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
