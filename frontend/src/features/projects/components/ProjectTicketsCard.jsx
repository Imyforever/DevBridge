// Tarjeta de reportes de problemas asociados al proyecto.
import { ticketsApi } from '../../../services/ticketsApi.js';
import { date } from '../../../shared/lib/format.js';
import { SeverityBadge, StatusBadge } from '../../../shared/ui/index.js';

export function ProjectTicketsCard({ tickets, userRole, onAct }) {
  return (
    <div className="card">
      <h2>Reportes de problemas</h2>
      {tickets?.length ? (
        <div className="table-wrap">
          <table>
            <tbody>
              {tickets.map(({ ticket: t, raisedIn }) => (
                <tr key={t.id}>
                  <td>
                    <strong>{t.title}</strong>
                    <div className="muted small">{t.description}</div>
                    <div className="muted small">
                      Surgió en {raisedIn.name} · {date(t.createdAt)}
                    </div>
                  </td>
                  <td>
                    <SeverityBadge value={t.severity} />
                  </td>
                  <td className="td-actions">
                    {userRole === 'CLIENT' ? (
                      <StatusBadge value={t.status} />
                    ) : (
                      <select
                        value={t.status}
                        aria-label="Estado del reporte"
                        style={{ width: 'auto' }}
                        onChange={(e) =>
                          onAct(() => ticketsApi.updateStatus(t.id, e.target.value))
                        }
                      >
                        <option value="ABIERTO">Abierto</option>
                        <option value="EN_PROCESO">En proceso</option>
                        <option value="RESUELTO">Resuelto</option>
                      </select>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted" style={{ marginBottom: 0 }}>
          No hay problemas reportados.
        </p>
      )}
    </div>
  );
}
