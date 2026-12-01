// Layout para páginas públicas (Portada, Inicio de sesión, Registro y Recuperación).
import { Link } from 'react-router-dom';
import { SHOW_THEME_TOGGLE } from '../../shared/hooks/useTheme.js';
import { Icon } from '../../shared/ui/index.js';

const THEME_ICON = { dark: 'Moon', light: 'Sun', auto: 'Monitor' };
const THEME_LABEL = { dark: 'oscuro', light: 'claro', auto: 'automático' };

export function PublicLayout({ theme, onCycleTheme, children }) {
  return (
    <div className="public-shell">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark">
            <Icon name="GitBranch" size={18} />
          </span>
          <span>DevBridge</span>
          <span className="brand-sub hide-sm">Studios</span>
        </Link>

        <div className="spacer" />

        <div className="row">
          {SHOW_THEME_TOGGLE && (
            <button
              type="button"
              className="btn-icon"
              onClick={onCycleTheme}
              aria-label={`Tema: ${theme}`}
              title={`Tema: ${THEME_LABEL[theme] ?? theme}`}
            >
              <Icon name={THEME_ICON[theme] || 'Monitor'} size={18} />
            </button>
          )}
          <Link to="/login" className="btn btn-sm">
            Iniciar sesión
          </Link>
          <Link to="/register" className="btn btn-sm btn-primary">
            Crear cuenta
          </Link>
        </div>
      </header>

      <main id="main" className="public-main">
        {children}
      </main>

      <footer className="footer">
        © {new Date().getFullYear()} DevBridge Studios · Mérida, Yucatán
      </footer>
    </div>
  );
}
