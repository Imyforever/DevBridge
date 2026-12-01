// Tarjeta de sesiones activas del usuario con cierre remoto confirmado mediante SweetAlert2.
import { authApi } from '../../../services/authApi.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { confirm, showError } from '../../../shared/lib/alerts.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { dateTime } from '../../../shared/lib/format.js';
import { Skeleton, Icon, EmptyState, ErrorState } from '../../../shared/ui/index.js';

export function ActiveSessionsCard() {
  const { data, loading, error, reload } = useApi('/auth/sessions');
  const { logout, notify } = useAuth();

  async function closeAll() {
    const ok = await confirm({
      title: 'Cerrar todas las sesiones',
      message: 'Se cerrará tu sesión en todos tus dispositivos, incluido este.',
      confirmLabel: 'Cerrar todas',
      danger: true,
    });
    if (!ok) return;
    try {
      await authApi.logoutAll();
      notify('Sesiones cerradas', 'success');
      logout();
    } catch (err) {
      showError(err);
    }
  }

  return (
    <div className="card">
      <div className="row between">
        <h2>
          Dispositivos con <span className="hl-gold">sesión</span> abierta
        </h2>
        <div className="row">
          <button type="button" className="btn-sm" onClick={reload}>
            <Icon name="RefreshCw" size={14} />
            <span>Actualizar</span>
          </button>
          <button type="button" className="btn-sm btn-danger" onClick={closeAll}>
            Cerrar todas
          </button>
        </div>
      </div>
      <p className="muted small">
        Si ves un dispositivo que no reconoces, cierra todas las sesiones y cambia tu contraseña.
      </p>
      {loading && !data ? (
        <Skeleton />
      ) : error && !data ? (
        <ErrorState
          title="No pudimos cargar tus sesiones activas"
          message={error}
          onRetry={reload}
        />
      ) : data?.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Dispositivo</th>
                <th>Dirección IP</th>
                <th>Inicio</th>
                <th>Última actividad</th>
              </tr>
            </thead>
            <tbody>
              {data.map(({ session: s }) => (
                <tr key={s.id}>
                  <td className="small">{s.userAgent || 'Desconocido'}</td>
                  <td className="tabular">{s.ip}</td>
                  <td className="tabular">{dateTime(s.createdAt)}</td>
                  <td className="tabular">{dateTime(s.lastUsedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState icon="Monitor" title="No hay sesiones activas registradas" />
      )}
    </div>
  );
}
