// Pestaña de resumen: sección "Dinero", "Programadores por aprobar", avance de proyectos y destacados.
import { adminApi } from '../../../services/adminApi.js';
import { useLive } from '../../../context/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { money } from '../../../shared/lib/format.js';
import CountUp from '../../../shared/reactbits/CountUp/CountUp.jsx';
import { PhaseBadge, Skeleton, Stat, ErrorState } from '../../../shared/ui/index.js';
import { AdminApprovalsTab } from './AdminApprovalsTab.jsx';

export function AdminSummaryTab() {
  const { data, loading, error, reload } = useApi(adminApi.dashboardPath());
  useLive(['project:update', 'project:paid', 'project:new'], () => reload());

  if (loading && !data) {
    return (
      <div className="grid grid-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="card">
            <Skeleton rows={2} />
          </div>
        ))}
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="card">
        <ErrorState
          title="No pudimos cargar el resumen general"
          message={error}
          onRetry={reload}
        />
      </div>
    );
  }

  if (!data) return null;

  const { profit, bottlenecks, top } = data;
  const pendingPay = Math.max(0, (profit.revenue ?? 0) - (profit.collected ?? 0));

  return (
    <div className="stack">
      <section className="card money-section stack" aria-labelledby="dinero-heading">
        <div>
          <h2 id="dinero-heading" style={{ margin: 0 }}>
            <span className="hl-gold">Dinero</span>
          </h2>
          <p className="muted small" style={{ margin: 0 }}>
            Resumen claro de lo facturado, la ganancia de la agencia y los pagos pendientes.
          </p>
        </div>

        <div className="grid grid-4">
          <Stat label="Facturado" value={money(profit.revenue)} icon="BarChart3" />
          <Stat
            label="Ganancia de la agencia"
            value={money(profit.commission)}
            icon="Coins"
            gold
          />
          <Stat
            label="Pagos pendientes"
            value={money(pendingPay)}
            icon="Clock"
            gold={pendingPay > 0}
          />
          <Stat
            label="Ganancia en proyectos activos"
            value={money(profit.pipelineCommission)}
            icon="TrendingUp"
          />
        </div>

        <p className="muted small tabular" style={{ margin: 0 }}>
          Proyectos entregados: <strong><CountUp to={profit.delivered ?? 0} /></strong> · Ya cobrado a
          clientes: <strong>{money(profit.collected)}</strong>
        </p>
      </section>

      <AdminApprovalsTab />

      <div className="grid grid-2">
        <div className="card">
          <h2>Avance de los proyectos</h2>
          <p className="muted small">
            Proyectos en cada etapa, días promedio y reportes de problemas abiertos.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Etapa</th>
                  <th>Proyectos</th>
                  <th>Días prom.</th>
                  <th>Reportes abiertos</th>
                </tr>
              </thead>
              <tbody>
                {bottlenecks.map((b) => (
                  <tr key={b.phase.key}>
                    <td>
                      <PhaseBadge phase={b.phase} />
                    </td>
                    <td className="tabular">
                      <CountUp to={b.projects} />
                    </td>
                    <td className="tabular">
                      <CountUp to={b.avgDays} />
                    </td>
                    <td className="tabular">
                      <CountUp to={b.openTickets} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h2>Programadores destacados</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Programador</th>
                  <th>Entregados</th>
                  <th className="td-actions">Pagado</th>
                </tr>
              </thead>
              <tbody>
                {top.map((t) => (
                  <tr key={t.developer.id}>
                    <td>
                      <strong>{t.developer.name}</strong>{' '}
                      <span className="muted small">★ {t.developer.rating}</span>
                    </td>
                    <td className="tabular">
                      <CountUp to={t.delivered} />
                    </td>
                    <td className="td-actions tabular">{money(t.earned)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
