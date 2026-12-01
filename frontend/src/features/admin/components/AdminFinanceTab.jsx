// Pestaña de Finanzas (PostgreSQL): resumen, retiros con aprobación/rechazo (409), pagos y billeteras.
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
  Modal,
  Skeleton,
  Stat,
  StatusBadge,
} from '../../../shared/ui/index.js';

const CONFLICT_MESSAGES = {
  SALDO_INSUFICIENTE: 'Saldo insuficiente en la billetera del programador para aprobar este retiro.',
  RETIRO_YA_RESUELTO: 'Otro administrador ya resolvió este retiro.',
};

export function AdminFinanceTab() {
  const { notify } = useAuth();
  const [paymentFilter, setPaymentFilter] = useState('');
  const [withdrawalFilter, setWithdrawalFilter] = useState('');

  const summary = useApi(financeApi.summaryPath());
  const withdrawals = useApi(financeApi.withdrawalsPath(withdrawalFilter));
  const payments = useApi(financeApi.paymentsPath(paymentFilter));
  const wallets = useApi(financeApi.walletsPath());

  const pagedWithdrawals = usePaged(withdrawals.data, 10);
  const pagedPayments = usePaged(payments.data, 10);
  const pagedWallets = usePaged(wallets.data, 10);

  // Estado del modal de aprobación/rechazo de retiro
  const [decision, setDecision] = useState(null); // { retiro, type: 'approve' | 'reject' }
  const [nota, setNota] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  // Estado del modal de reembolso de pago (actualización sobre PostgreSQL + Neo4j)
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [refundError, setRefundError] = useState('');

  const refreshAll = () => {
    summary.reload();
    withdrawals.reload();
    payments.reload();
    wallets.reload();
  };

  useLive(
    ['withdrawal:requested', 'withdrawal:approved', 'withdrawal:rejected', 'project:paid', 'payment:refunded'],
    () => refreshAll(),
  );

  function openDecision(retiro, type) {
    setDecision({ retiro, type });
    setNota('');
    setModalError('');
  }

  function openRefund(pago) {
    setRefundTarget(pago);
    setRefundReason('');
    setRefundError('');
  }

  async function handleConfirmRefund(e) {
    e.preventDefault();
    if (!refundTarget) return;
    setRefundSubmitting(true);
    setRefundError('');
    try {
      await financeApi.refundPayment(refundTarget.id, refundReason.trim());
      notify('Pago marcado como reembolsado correctamente.', 'success');
      setRefundTarget(null);
      refreshAll();
    } catch (err) {
      const msg = cleanErrorMessage(err);
      setRefundError(msg);
      showError(err);
      if (err?.status === 409) refreshAll();
    } finally {
      setRefundSubmitting(false);
    }
  }

  async function handleConfirmDecision(e) {
    e.preventDefault();
    if (!decision) return;
    setSubmitting(true);
    setModalError('');
    try {
      const trimmedNota = nota.trim();
      if (decision.type === 'approve') {
        await financeApi.approveWithdrawal(decision.retiro.id, trimmedNota);
        notify('Retiro aprobado correctamente.', 'success');
      } else {
        await financeApi.rejectWithdrawal(decision.retiro.id, trimmedNota);
        notify('Retiro rechazado.', 'info');
      }
      setDecision(null);
      refreshAll();
    } catch (err) {
      if (err?.status === 409 || CONFLICT_MESSAGES[err?.code]) {
        const msg = CONFLICT_MESSAGES[err.code] || cleanErrorMessage(err);
        setModalError(msg);
        showError({ ...err, message: msg });
        refreshAll();
      } else {
        const msg = cleanErrorMessage(err);
        setModalError(msg);
        showError(err);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="stack">
      <div className="row between">
        <div className="row">
          <h2 style={{ margin: 0 }}>
            <span className="hl-gold">Finanzas</span>
          </h2>
          <DbBadge engine="postgresql" />
        </div>
        <button type="button" className="btn-sm" onClick={refreshAll}>
          <Icon name="RefreshCw" size={15} />
          <span>Actualizar todo</span>
        </button>
      </div>

      {/* Tarjetas de resumen */}
      {summary.loading && !summary.data ? (
        <div className="grid grid-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="card">
              <Skeleton rows={2} />
            </div>
          ))}
        </div>
      ) : summary.error && !summary.data ? (
        <div className="card">
          <ErrorState
            title="No pudimos cargar el resumen financiero"
            message={summary.error}
            onRetry={summary.reload}
          />
        </div>
      ) : summary.data ? (
        <div className="grid grid-3">
          <Stat label="Ingresos totales" value={moneyExact(summary.data.ingresos)} icon="BarChart3" />
          <Stat
            label="Comisiones agencia"
            value={moneyExact(summary.data.comisiones)}
            icon="Coins"
            gold
          />
          <Stat
            label="Pagos pendientes"
            value={moneyExact(summary.data.pagosPendientes)}
            icon="Clock"
          />
          <Stat
            label="Saldo en billeteras"
            value={moneyExact(summary.data.saldoBilleteras)}
            icon="Wallet"
          />
          <Stat
            label="Retiros pendientes"
            value={moneyExact(summary.data.retirosPendientes)}
            icon="ArrowUpRight"
            gold={Number(summary.data.retirosPendientes) > 0}
          />
        </div>
      ) : null}

      {/* Tabla de retiros */}
      <section className="card stack" aria-labelledby="retiros-heading">
        <div className="row between">
          <div>
            <h3 id="retiros-heading" style={{ margin: 0 }}>
              Solicitudes de retiro
            </h3>
            <p className="muted small" style={{ margin: 0 }}>
              Aprueba o rechaza retiros de saldo de programadores con control de concurrencia.
            </p>
          </div>
          <div className="row">
            <label htmlFor="fin-w-filter" style={{ margin: 0 }}>
              Estado:
            </label>
            <select
              id="fin-w-filter"
              value={withdrawalFilter}
              onChange={(e) => setWithdrawalFilter(e.target.value)}
              style={{ width: 'auto' }}
            >
              <option value="">Todos</option>
              <option value="SOLICITADO">Solicitado</option>
              <option value="APROBADO">Aprobado</option>
              <option value="RECHAZADO">Rechazado</option>
            </select>
          </div>
        </div>

        {withdrawals.loading && !withdrawals.data ? (
          <Skeleton rows={4} />
        ) : withdrawals.error && !withdrawals.data ? (
          <ErrorState
            title="No pudimos cargar los retiros"
            message={withdrawals.error}
            onRetry={withdrawals.reload}
          />
        ) : pagedWithdrawals.slice.length ? (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Programador</th>
                    <th>Monto</th>
                    <th>Estado</th>
                    <th>Nota</th>
                    <th>Solicitado</th>
                    <th>Resuelto</th>
                    <th className="td-actions">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedWithdrawals.slice.map((w) => (
                    <tr key={w.id}>
                      <td>
                        <strong>{w.nombre || `Programador #${w.desarrolladorId}`}</strong>
                      </td>
                      <td className="tabular">
                        <strong>{moneyExact(w.monto)}</strong>
                      </td>
                      <td>
                        <StatusBadge value={w.estado} />
                      </td>
                      <td className="small muted">{w.nota || '—'}</td>
                      <td className="small tabular">{dateTime(w.solicitadoEn)}</td>
                      <td className="small tabular">
                        {w.resueltoEn ? (
                          <span>
                            {dateTime(w.resueltoEn)}
                            {w.resueltoPor ? ` · ${w.resueltoPor}` : ''}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="td-actions">
                        {w.estado === 'SOLICITADO' ? (
                          <div className="row">
                            <button
                              type="button"
                              className="btn-sm btn-success"
                              onClick={() => openDecision(w, 'approve')}
                            >
                              <Icon name="Check" size={15} />
                              <span>Aprobar</span>
                            </button>
                            <button
                              type="button"
                              className="btn-sm btn-danger"
                              onClick={() => openDecision(w, 'reject')}
                            >
                              <Icon name="X" size={15} />
                              <span>Rechazar</span>
                            </button>
                          </div>
                        ) : (
                          <span className="muted small">Resuelto</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pagedWithdrawals.pager}
          </>
        ) : (
          <EmptyState
            icon="Wallet"
            title="No hay retiros registrados"
            description="Cuando un programador solicite un retiro aparecerá aquí."
          />
        )}
      </section>

      {/* Tabla de pagos */}
      <section className="card stack" aria-labelledby="pagos-heading">
        <div className="row between">
          <div>
            <h3 id="pagos-heading" style={{ margin: 0 }}>
              Pagos de clientes
            </h3>
            <p className="muted small" style={{ margin: 0 }}>
              Registro transaccional de cobros en PostgreSQL.
            </p>
          </div>
          <div className="row">
            <label htmlFor="fin-p-filter" style={{ margin: 0 }}>
              Estado:
            </label>
            <select
              id="fin-p-filter"
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              style={{ width: 'auto' }}
            >
              <option value="">Todos</option>
              <option value="PENDIENTE">Pendiente</option>
              <option value="PAGADO">Pagado</option>
              <option value="REEMBOLSADO">Reembolsado</option>
            </select>
          </div>
        </div>

        {payments.loading && !payments.data ? (
          <Skeleton rows={4} />
        ) : payments.error && !payments.data ? (
          <ErrorState
            title="No pudimos cargar los pagos"
            message={payments.error}
            onRetry={payments.reload}
          />
        ) : pagedPayments.slice.length ? (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Proyecto</th>
                    <th>Cliente</th>
                    <th>Monto</th>
                    <th>Proveedor</th>
                    <th>Estado</th>
                    <th>Creado</th>
                    <th>Pagado</th>
                    <th className="td-actions">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedPayments.slice.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.proyectoTitulo || `Proyecto #${p.proyectoId}`}</strong>
                      </td>
                      <td>{p.clienteNombre || '—'}</td>
                      <td className="tabular">
                        <strong>{moneyExact(p.monto)}</strong>{' '}
                        <span className="muted small">{p.moneda || 'MXN'}</span>
                      </td>
                      <td className="small">{p.proveedor || '—'}</td>
                      <td>
                        <StatusBadge value={p.estado} />
                      </td>
                      <td className="small tabular">{dateTime(p.creadoEn)}</td>
                      <td className="small tabular">{dateTime(p.pagadoEn)}</td>
                      <td className="td-actions">
                        {p.estado === 'PAGADO' ? (
                          <button
                            type="button"
                            className="btn-sm btn-danger"
                            onClick={() => openRefund(p)}
                          >
                            <Icon name="RefreshCw" size={14} />
                            <span>Reembolsar</span>
                          </button>
                        ) : (
                          <span className="muted small">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pagedPayments.pager}
          </>
        ) : (
          <EmptyState
            icon="Coins"
            title="No hay pagos registrados"
            description="No se encontraron pagos con el filtro seleccionado."
          />
        )}
      </section>

      {/* Tabla de billeteras */}
      <section className="card stack" aria-labelledby="billeteras-heading">
        <div>
          <h3 id="billeteras-heading" style={{ margin: 0 }}>
            Billeteras de programadores
          </h3>
          <p className="muted small" style={{ margin: 0 }}>
            Saldo disponible por programador y última actualización.
          </p>
        </div>

        {wallets.loading && !wallets.data ? (
          <Skeleton rows={4} />
        ) : wallets.error && !wallets.data ? (
          <ErrorState
            title="No pudimos cargar las billeteras"
            message={wallets.error}
            onRetry={wallets.reload}
          />
        ) : pagedWallets.slice.length ? (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Programador</th>
                    <th>Correo</th>
                    <th>Saldo disponible</th>
                    <th>Actualizado</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedWallets.slice.map((b) => (
                    <tr key={b.desarrolladorId}>
                      <td>
                        <strong>{b.nombre}</strong>
                      </td>
                      <td className="small muted">{b.email}</td>
                      <td className="tabular">
                        <strong>{moneyExact(b.saldo)}</strong>
                      </td>
                      <td className="small tabular">{dateTime(b.actualizadoEn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pagedWallets.pager}
          </>
        ) : (
          <EmptyState
            icon="Wallet"
            title="Sin billeteras registradas"
            description="Aún no hay saldos registrados para programadores."
          />
        )}
      </section>

      {/* Modal para aprobar o rechazar retiro */}
      {decision && (
        <Modal
          title={
            decision.type === 'approve'
              ? `Aprobar retiro de ${decision.retiro.nombre || 'programador'}`
              : `Rechazar retiro de ${decision.retiro.nombre || 'programador'}`
          }
          onClose={() => !submitting && setDecision(null)}
          size="sm"
        >
          <form onSubmit={handleConfirmDecision} className="stack">
            <p style={{ margin: 0 }}>
              Monto solicitado: <strong className="tabular">{moneyExact(decision.retiro.monto)}</strong>
            </p>

            {modalError && (
              <div className="alert-inline" role="alert">
                <Icon name="AlertTriangle" size={18} />
                <span>{modalError}</span>
              </div>
            )}

            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="retiro-nota">Nota (opcional)</label>
              <textarea
                id="retiro-nota"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder={
                  decision.type === 'approve'
                    ? 'Ej. Transferencia SPEI realizada'
                    : 'Ej. Motivo del rechazo'
                }
                maxLength={500}
                disabled={submitting}
              />
            </div>

            <div className="row end">
              <button
                type="button"
                onClick={() => setDecision(null)}
                disabled={submitting}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className={decision.type === 'approve' ? 'btn-success' : 'btn-danger-solid'}
                disabled={submitting}
              >
                {submitting
                  ? 'Procesando…'
                  : decision.type === 'approve'
                    ? 'Confirmar aprobación'
                    : 'Confirmar rechazo'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal para marcar pago como reembolsado */}
      {refundTarget && (
        <Modal
          title="Registrar reembolso de pago"
          onClose={() => !refundSubmitting && setRefundTarget(null)}
          size="sm"
        >
          <form onSubmit={handleConfirmRefund} className="stack">
            <p style={{ margin: 0 }}>
              Proyecto: <strong>{refundTarget.proyectoTitulo}</strong>
            </p>
            <p style={{ margin: 0 }}>
              Monto a reembolsar:{' '}
              <strong className="tabular">
                {moneyExact(refundTarget.monto)} {refundTarget.moneda || 'MXN'}
              </strong>
            </p>
            <p className="muted small" style={{ margin: 0 }}>
              Esta acción actualiza atómicamente el estado del pago en PostgreSQL y sincroniza el proyecto en Neo4j.
            </p>

            {refundError && (
              <div className="alert-inline" role="alert">
                <Icon name="AlertTriangle" size={18} />
                <span>{refundError}</span>
              </div>
            )}

            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="refund-motivo">Motivo del reembolso (opcional)</label>
              <textarea
                id="refund-motivo"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Ej. Acuerdo de devolución con el cliente"
                maxLength={500}
                disabled={refundSubmitting}
              />
            </div>

            <div className="row end">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                disabled={refundSubmitting}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn-danger-solid"
                disabled={refundSubmitting}
              >
                {refundSubmitting ? 'Procesando…' : 'Confirmar reembolso'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
