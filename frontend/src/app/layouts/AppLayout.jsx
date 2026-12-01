// Layout autenticado: barra lateral fija izquierda (barra inferior en móvil <768px) y barra superior contextual.
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { showError } from '../../shared/lib/alerts.js';
import {
  HOME_BY_ROLE,
  MODE_NAME,
  NAV_BY_ROLE,
  ROLE_NAME,
} from '../../shared/lib/constants.js';
import { SHOW_THEME_TOGGLE } from '../../shared/hooks/useTheme.js';
import { Icon, NotificationBell } from '../../shared/ui/index.js';
import { getRouteMeta } from '../routes.jsx';

const THEME_ICON = { dark: 'Moon', light: 'Sun', auto: 'Monitor' };
const THEME_LABEL = { dark: 'oscuro', light: 'claro', auto: 'automático' };

export function AppLayout({ theme, onCycleTheme, children }) {
  const { user, logout, switchRole } = useAuth();
  const location = useLocation();
  const nav = useNavigate();

  const navItems = NAV_BY_ROLE[user.role] || [];
  const meta = getRouteMeta(location.pathname, user);

  async function handleRoleSwitch(nextRole) {
    if (nextRole === user.role) return;
    try {
      await switchRole(nextRole);
      nav(HOME_BY_ROLE[nextRole]);
    } catch (err) {
      showError(err);
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Navegación principal">
        <Link to={HOME_BY_ROLE[user.role]} className="brand sidebar-brand">
          <span className="brand-mark">
            <Icon name="GitBranch" size={18} />
          </span>
          <span>DevBridge</span>
        </Link>

        {user.roles?.length > 1 && (
          <div className="sidebar-mode">
            <span className="sidebar-mode-label">Modo activo</span>
            <div
              className="segmented"
              role="radiogroup"
              aria-label="Modo: Cliente / Programador"
              style={{ marginBottom: 0 }}
            >
              {user.roles.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={user.role === r}
                  className={user.role === r ? 'active' : ''}
                  onClick={() => handleRoleSwitch(r)}
                >
                  {MODE_NAME[r] ?? ROLE_NAME[r] ?? r}
                </button>
              ))}
            </div>
          </div>
        )}

        <nav className="sidebar-nav" aria-label="Menú del rol">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === HOME_BY_ROLE[user.role]}
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`.trim()}
            >
              <Icon name={item.icon} size={18} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <span className="sidebar-user-name">{user.name}</span>
            <span className="sidebar-user-role">{ROLE_NAME[user.role]}</span>
          </div>
          <div className="row between">
            {SHOW_THEME_TOGGLE && (
              <button
                type="button"
                className="btn-sm"
                onClick={onCycleTheme}
                aria-label={`Tema: ${theme}`}
                title={`Tema: ${THEME_LABEL[theme] ?? theme}`}
              >
                <Icon name={THEME_ICON[theme] || 'Monitor'} size={16} />
                <span className="hide-sm">Tema: {THEME_LABEL[theme]}</span>
              </button>
            )}
            <button type="button" className="btn-sm" onClick={logout}>
              <Icon name="LogOut" size={16} />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="app-main-col">
        <header className="app-topbar">
          {meta.renderH1 ? (
            <h1 className="app-topbar-title">{meta.title}</h1>
          ) : (
            <div className="app-topbar-title">{meta.title}</div>
          )}

          <div className="row">
            {meta.action && (
              <Link to={meta.action.to} className="btn btn-sm btn-primary">
                <Icon name={meta.action.icon} size={16} />
                <span>{meta.action.label}</span>
              </Link>
            )}
            <NotificationBell />
          </div>
        </header>

        <main id="main" className="app-content">
          {children}
        </main>

        <footer className="footer">
          © {new Date().getFullYear()} DevBridge Studios · Mérida, Yucatán
        </footer>
      </div>
    </div>
  );
}
