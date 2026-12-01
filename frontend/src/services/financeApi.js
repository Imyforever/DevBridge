// Servicio de finanzas (PostgreSQL): resumen, pagos, billeteras y retiros (admin y desarrollador).
import { api } from './http.js';

export const financeApi = {
  summaryPath: () => '/finance/summary',
  paymentsPath: (estado = '') =>
    `/finance/payments${estado ? `?estado=${encodeURIComponent(estado)}` : ''}`,
  walletsPath: () => '/finance/wallets',
  withdrawalsPath: (estado = '') =>
    `/finance/withdrawals${estado ? `?estado=${encodeURIComponent(estado)}` : ''}`,
  myWalletPath: () => '/me/wallet',

  approveWithdrawal: (id, nota) =>
    api(`/finance/withdrawals/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: nota ? { nota } : {},
    }),
  rejectWithdrawal: (id, nota) =>
    api(`/finance/withdrawals/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: nota ? { nota } : {},
    }),
  refundPayment: (id, motivo) =>
    api(`/finance/payments/${encodeURIComponent(id)}/refund`, {
      method: 'POST',
      body: motivo ? { motivo } : {},
    }),
  requestWithdrawal: (monto) =>
    api('/me/withdrawals', {
      method: 'POST',
      body: { monto: Number(monto) },
    }),
};
