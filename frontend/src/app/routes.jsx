// Tabla declarativa de rutas, metadatos de encabezado con marcatexto dorado y acciones principales (OCP).
import { lazy } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { HOME_BY_ROLE } from '../shared/lib/constants.js';
import { EmptyState } from '../shared/ui/index.js';
import { PrivateRoute } from './guards/PrivateRoute.jsx';

const LandingPage = lazy(() => import('../features/landing/pages/LandingPage.jsx'));
const LoginPage = lazy(() => import('../features/auth/pages/LoginPage.jsx'));
const RegisterPage = lazy(() => import('../features/auth/pages/RegisterPage.jsx'));
const ForgotPage = lazy(() => import('../features/auth/pages/ForgotPage.jsx'));
const ResetPage = lazy(() => import('../features/auth/pages/ResetPage.jsx'));
const AccountPage = lazy(() => import('../features/account/pages/AccountPage.jsx'));
const ProjectDetailPage = lazy(() => import('../features/projects/pages/ProjectDetailPage.jsx'));
const ClientDashboardPage = lazy(() => import('../features/client/pages/ClientDashboardPage.jsx'));
const DevDashboardPage = lazy(() => import('../features/developer/pages/DevDashboardPage.jsx'));
const AdminDashboardPage = lazy(() => import('../features/admin/pages/AdminDashboardPage.jsx'));

function NotFoundPage() {
  return (
    <div className="page">
      <div className="card">
        <EmptyState
          icon="Compass"
          title="No encontramos esta página"
          description="Revisa la dirección o regresa al inicio para continuar."
          action={
            <Link to="/" className="btn btn-primary">
              Volver al inicio
            </Link>
          }
        />
      </div>
    </div>
  );
}

const ROUTE_META = {
  '/client': (user) => ({
    title: (
      <>
        Mis <span className="hl-gold">proyectos</span>
      </>
    ),
    renderH1: true,
    action:
      user?.role === 'CLIENT'
        ? { label: 'Nueva solicitud', to: '/client?tab=new', icon: 'PlusCircle' }
        : null,
  }),
  '/dev': (user) => ({
    title: (
      <>
        Hola, <span className="hl-gold">{user?.name?.split(' ')[0] ?? 'Programador'}</span>
      </>
    ),
    renderH1: true,
    action:
      user?.status && user.status !== 'APPROVED'
        ? { label: 'Completar Sobre ti', to: '/account', icon: 'UserCheck' }
        : { label: 'Mi perfil técnico', to: '/dev?tab=profile', icon: 'Sliders' },
  }),
  '/admin': () => ({
    title: (
      <>
        Panel <span className="hl-gold">general</span>
      </>
    ),
    renderH1: true,
    action: { label: 'Revisar solicitudes', to: '/admin?tab=requests', icon: 'Inbox' },
  }),
  '/account': (user) => ({
    title: (
      <>
        Mi <span className="hl-gold">cuenta</span>
      </>
    ),
    renderH1: true,
    action: user ? { label: 'Ir a mi panel', to: HOME_BY_ROLE[user.role], icon: 'FolderKanban' } : null,
  }),
};

export function getRouteMeta(pathname, user) {
  if (ROUTE_META[pathname]) return ROUTE_META[pathname](user);
  if (pathname.startsWith('/proyecto/')) {
    return {
      title: (
        <>
          Detalle del <span className="hl-gold">proyecto</span>
        </>
      ),
      renderH1: false,
      action: user
        ? { label: 'Volver a mi panel', to: HOME_BY_ROLE[user.role], icon: 'FolderKanban' }
        : null,
    };
  }
  return { title: 'DevBridge Studios', renderH1: false, action: null };
}

export function buildRoutes(user, location) {
  const home = user ? HOME_BY_ROLE[user.role] : '/';
  return [
    {
      path: '/',
      element: user ? <Navigate to={home} replace /> : <LandingPage />,
    },
    {
      path: '/login',
      element: user ? (
        <Navigate to={location.state?.from || home} replace />
      ) : (
        <LoginPage />
      ),
    },
    {
      path: '/register',
      element: user ? <Navigate to={home} replace /> : <RegisterPage />,
    },
    {
      path: '/forgot',
      element: <ForgotPage />,
    },
    {
      path: '/reset',
      element: <ResetPage />,
    },
    {
      path: '/client',
      element: (
        <PrivateRoute role="CLIENT">
          <ClientDashboardPage />
        </PrivateRoute>
      ),
    },
    {
      path: '/dev',
      element: (
        <PrivateRoute role="DEVELOPER">
          <DevDashboardPage />
        </PrivateRoute>
      ),
    },
    {
      path: '/admin',
      element: (
        <PrivateRoute role="ADMIN">
          <AdminDashboardPage />
        </PrivateRoute>
      ),
    },
    {
      path: '/account',
      element: (
        <PrivateRoute>
          <AccountPage />
        </PrivateRoute>
      ),
    },
    {
      path: '/proyecto/:ref',
      element: (
        <PrivateRoute>
          <ProjectDetailPage />
        </PrivateRoute>
      ),
    },
    {
      path: '*',
      element: <NotFoundPage />,
    },
  ];
}
