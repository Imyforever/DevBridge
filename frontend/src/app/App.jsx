// Componente raíz de composición: selecciona layout (Público o App) y monta la tabla de rutas.
import { Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../shared/hooks/useTheme.js';
import { Skeleton, Toasts } from '../shared/ui/index.js';
import { PublicLayout } from './layouts/PublicLayout.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';
import { buildRoutes } from './routes.jsx';

export default function App() {
  const { user } = useAuth();
  const [theme, cycleTheme] = useTheme();
  const location = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const routes = buildRoutes(user, location);
  const isPublicPage = !user;
  const Layout = isPublicPage ? PublicLayout : AppLayout;

  return (
    <>
      <a href="#main" className="skip-link">
        Saltar al contenido
      </a>
      <Layout theme={theme} onCycleTheme={cycleTheme}>
        <Suspense
          fallback={
            <div className="page">
              <Skeleton rows={5} />
            </div>
          }
        >
          <Routes>
            {routes.map((r) => (
              <Route key={r.path} path={r.path} element={r.element} />
            ))}
          </Routes>
        </Suspense>
      </Layout>
      <Toasts />
    </>
  );
}
