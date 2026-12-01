// Guardia de rutas autenticadas y verificación declarativa de rol activo.
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { HOME_BY_ROLE } from '../../shared/lib/constants.js';
import { Skeleton } from '../../shared/ui/index.js';

export function PrivateRoute({ role, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="page">
        <Skeleton rows={4} />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (role && user.role !== role) {
    return <Navigate to={HOME_BY_ROLE[user.role]} replace />;
  }

  return children;
}
