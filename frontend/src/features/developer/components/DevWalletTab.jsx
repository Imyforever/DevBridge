// Pestaña Mi billetera del programador (PostgreSQL): saldo, movimientos, retiros y solicitud de retiro.
import { useState } from 'react';
import { financeApi } from '../../../services/financeApi.js';
import { useAuth, useLive } from '../../../context/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { usePaged } from '../../../shared/hooks/usePaged.jsx';
import { cleanErrorMessage, showError } from '../../../shared/lib/alerts.js';
import { dateTime, moneyExact } from '../../../shared/lib/format.js';
import {
  DbBadge,
  EmptyState,
  ErrorState,
  Icon,
  Skeleton,
  Stat,
  StatusBadge,
} from '../../../shared/ui/index.js';

export function DevWalletTab() {
  const { notify } = useAuth();
  const { data, loading, error, reload } = useApi(financeApi.myWalletPath());
  useLive(['withdrawal:approved', 'withdrawal:rejected', 'project:paid'], () => reload());

  const [monto, setMonto] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const movimientos = data?.movimientos ?? [];
  const retiros = data?.retiros ?? [];
  const saldo = Number(data?.saldo ?? 0);

  const pagedMovs = usePaged(movimientos, 10);
  const pagedRetiros = usePaged(retiros, 10);

  async function handleWithdraw(e) {
    e.preventDefault();
    setFormError('');
    const num = Number(monto);
    if (!Number.isFinite(num) || num <= 0) {
      setFormError('Ingresa un monto mayor a $0.00 MXN.');
      return;
    }
    if (num > saldo) {
      setFormError(`El monto no puede superar tu saldo disponible (${moneyExact(saldo)}).`);
      return;
    }

    setSubmitting(true);
    try {
      await financeApi.requestWithdrawal(num);
      setMonto('');
      notify('Solicitud de retiro enviada correctamente.', 'success');
      reload();
    } catch (err) {
      if (err?.status === 409 || err?.code === 'SALDO_INSUFICIENTE') {
        const msg = 'Saldo insuficiente para realizar este retiro.';
        setFormError(msg);
        showError({ ...err, message: msg });
        reload();
      } else {
        const msg = cleanErrorMessage(err);
        setFormError(msg);
        showError(err);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="stack">
        <div className="grid grid-2">
          <div className="card">
            <Skeleton rows={3} />
          </div>
          <div className="card">
            <Skeleton rows={3} />
          </div>
        </div>
        <div className="card">
          <Skeleton rows={5} />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="card">
        <ErrorState
          title="No pudimos cargar tu billetera"
          message={error}
          onRetry={reload}
        />
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="grid grid-2">
        {/* Saldo disponible */}
        <div className="card stack" style={{ justifyContent: 'space-between' }}>
          <div className="row between">
            <div className="row">
              <h2 style={{ margin: 0 }}>Mi billetera</h2>
              <DbBadge engine="postgresql" />
            </div>
            <button type="button" className="btn-sm" onClick={reload} disabled={loading}>
              <Icon name="RefreshCw" size={15} />
              <span>Actualizar</span>
            </button>
          </div>

          <Stat
            label="Saldo disponible para retiro"
            value={moneyExact(saldo)}
            icon="Wallet"
            gold={saldo > 0}
            hint="Los abonos se acreditan automáticamente al entregarse y pagarse un proyecto."
          />
        </div>

        {/* Formulario Solicitar retiro */}
        <section className="card stack" aria-labelledby="solicitar-retiro-heading">
          <div>
            <h2 id="solicitar-retiro-heading" style={{ margin: 0 }}>
              Solicitar retiro
            </h2>
            <p className="muted small" style={{ margin: 0 }}>
              Solicita el depósito de tu saldo disponible (máximo {moneyExact(saldo)}).
            </p>
          </div>

          <form onSubmit={handleWithdraw} className="stack" noValidate>
            {formError && (
              <div className="alert-inline" role="alert">
                <Icon name="AlertTriangle" size={16} />
                <span>{formError}</span>
              </div>
            )}

            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="retiro-monto">Monto a retirar (MXN)</label>
              <input
                id="retiro-monto"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                max={saldo > 0 ? saldo : undefined}
                placeholder="Ej. 1500.00"
                value={monto}
                onChange={(e) => {
                  setMonto(e.target.value);
                  if (formError) setFormError('');
                }}
                disabled={submitting || saldo <= 0}
                required
              />
            </div>

            <div className="row end">
              <button
                type="submit"
                className="btn-primary"
                disabled={submitting || saldo <= 0}
              >
                <Icon name="ArrowUpRight" size={16} />
                <span>{submitting ? 'Enviando…' : 'Solicitar retiro'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Historial de movimientos */}
      <section className="card stack" aria-labelledby="movimientos-heading">
        <div>
          <h3 id="movimientos-heading" style={{ margin: 0 }}>
            Historial de movimientos
          </h3>
          <p className="muted small" style={{ margin: 0 }}>
            Abonos por proyectos entregados y retiros procesados.
          </p>
        </div>

        {pagedMovs.slice.length ? (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tipo</th>
                    <th>Monto</th>
                    <th>Saldo resultante</th>
                    <th>Proyecto</th>
                    <th>Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedMovs.slice.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <StatusBadge value={m.tipo} />
                      </td>
                      <td className="tabular">
                        <strong>
                          {m.tipo === 'ABONO' ? '+' : '-'}
                          {moneyExact(m.monto)}
                        </strong>
                      </td>
                      <td className="tabular">{moneyExact(m.saldoResultante)}</td>
                      <td className="small muted">
                        {m.proyectoTitulo || (m.proyectoId ? `Proyecto #${m.proyectoId.slice(0, 8)}` : (m.tipo === 'RETIRO' ? 'Retiro' : '—'))}
                      </td>
                      <td className="small tabular">{dateTime(m.creadoEn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pagedMovs.pager}
          </>
        ) : (
          <EmptyState
            icon="Coins"
            title="Sin movimientos aún"
            description="Tus abonos y retiros aparecerán aquí."
          />
        )}
      </section>

      {/* Mis retiros */}
      <section className="card stack" aria-labelledby="mis-retiros-heading">
        <div>
          <h3 id="mis-retiros-heading" style={{ margin: 0 }}>
            Mis solicitudes de retiro
          </h3>
          <p className="muted small" style={{ margin: 0 }}>
            Seguimiento del estado de tus retiros solicitados.
          </p>
        </div>

        {pagedRetiros.slice.length ? (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Monto</th>
                    <th>Estado</th>
                    <th>Nota</th>
                    <th>Solicitado</th>
                    <th>Resuelto</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedRetiros.slice.map((r) => (
                    <tr key={r.id}>
                      <td className="tabular">
                        <strong>{moneyExact(r.monto)}</strong>
                      </td>
                      <td>
                        <StatusBadge value={r.estado} />
                      </td>
                      <td className="small muted">{r.nota || '—'}</td>
                      <td className="small tabular">{dateTime(r.solicitadoEn)}</td>
                      <td className="small tabular">{dateTime(r.resueltoEn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pagedRetiros.pager}
          </>
        ) : (
          <EmptyState
            icon="Wallet"
            title="No has solicitado retiros"
            description="Cuando solicites un retiro podrás consultar su estado aquí."
          />
        )}
      </section>
    </div>
  );
}
