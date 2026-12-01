// Servicio financiero y de billeteras (PostgreSQL): resumen, pagos, reembolsos, billeteras y retiros.
import { badRequest, notFound } from '../utils/errors.js';
import { assertDeveloperApproved } from '../policies/roles.js';

export function createFinanceService({
  financeRepo,
  walletRepo,
  userRepo = null,
  projectRepo = null,
  dualTx = null,
  notifier = null,
} = {}) {
  async function ensureDeveloperApproved(devOrId) {
    const uid = typeof devOrId === 'string' ? devOrId : devOrId?.id ?? devOrId?.sub;
    if (userRepo?.findById && uid) {
      const dbUser = await userRepo.findById(uid);
      if (dbUser) {
        const status = dbUser.user ? dbUser.user.status : dbUser.status;
        assertDeveloperApproved({ status });
        return uid;
      }
    }
    if (typeof devOrId === 'object' && devOrId !== null) {
      assertDeveloperApproved(devOrId);
    }
    return uid;
  }

  const getSummary = () => financeRepo.getSummary();
  const listPayments = (estado = null) => financeRepo.listPayments(estado);
  const listWallets = () => walletRepo.listWallets();
  const listWithdrawals = (estado = null) => walletRepo.listWithdrawals(estado);

  async function getMyWallet(user) {
    const devId = await ensureDeveloperApproved(user);
    return walletRepo.getDeveloperWallet(devId);
  }

  async function requestWithdrawal(user, { monto }) {
    const devId = await ensureDeveloperApproved(user);
    const amount = Number(monto);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw badRequest('El monto del retiro debe ser mayor a 0');
    }
    // Asegura que el usuario exista en PostgreSQL antes de crear/bloquear su billetera
    if (financeRepo?.upsertUser && user?.email) {
      await financeRepo.upsertUser({
        id: devId,
        email: user.email,
        name: user.name || user.email,
        role: 'DEVELOPER',
      });
    }
    const retiro = await walletRepo.requestWithdrawal({
      desarrolladorId: devId,
      monto: Number(amount.toFixed(2)),
    });
    if (notifier?.notify) {
      await notifier.notify({
        event: 'withdrawal:requested',
        data: { id: retiro.id, desarrolladorId: devId, monto: retiro.monto },
        to: { roles: ['ADMIN'] },
        text: `${user.name || 'Un programador'} solicitó un retiro por $${retiro.monto.toFixed(2)} MXN`,
        link: '/admin?tab=finance',
      });
    }
    return retiro;
  }

  async function resolveWithdrawal(retiroId, adminUser, { aprobar, nota = null }) {
    const retiro = await walletRepo.resolveWithdrawal({
      retiroId,
      adminId: adminUser.id,
      aprobar: Boolean(aprobar),
      nota: nota ? String(nota).trim().slice(0, 500) : null,
    });
    if (notifier?.notify && retiro?.desarrolladorId) {
      await notifier.notify({
        event: aprobar ? 'withdrawal:approved' : 'withdrawal:rejected',
        data: { id: retiro.id, estado: retiro.estado, monto: retiro.monto },
        to: { userIds: [retiro.desarrolladorId] },
        text: aprobar
          ? `Tu retiro por $${retiro.monto.toFixed(2)} MXN fue aprobado.`
          : `Tu retiro por $${retiro.monto.toFixed(2)} MXN fue rechazado.${retiro.nota ? ` Motivo: ${retiro.nota}` : ''}`,
        link: '/dev?tab=wallet',
      });
    }
    return retiro;
  }

  const approveWithdrawal = (retiroId, adminUser, nota = null) =>
    resolveWithdrawal(retiroId, adminUser, { aprobar: true, nota });

  const rejectWithdrawal = (retiroId, adminUser, nota = null) =>
    resolveWithdrawal(retiroId, adminUser, { aprobar: false, nota });

  async function refundPayment(pagoId, adminUser, motivo = null) {
    const cleanMotivo = motivo ? String(motivo).trim().slice(0, 500) : null;

    const executeRefund = async ({ pg, neoProjectRepo }) => {
      const pago = await financeRepo.refundPayment({ pagoId, motivo: cleanMotivo }, pg);
      if (!pago) throw notFound('Pago');
      let projectTitle = null;
      if (neoProjectRepo?.markUnpaid) {
        const neoRow = await neoProjectRepo.markUnpaid(pago.proyectoId);
        projectTitle = neoRow?.title ?? null;
      }
      return { pago, projectTitle };
    };

    const { pago, projectTitle } =
      dualTx && projectRepo?.withNeo
        ? await dualTx(
            ({ pg, neo }) => executeRefund({ pg, neoProjectRepo: projectRepo.withNeo(neo) }),
            { target: `reembolso:${pagoId}`, userId: adminUser?.id ?? null },
          )
        : await executeRefund({ pg: null, neoProjectRepo: projectRepo });

    if (notifier?.notify && pago?.clienteId) {
      await notifier.notify({
        event: 'payment:refunded',
        data: { id: pago.id, projectId: pago.proyectoId, monto: pago.monto },
        to: { userIds: [pago.clienteId] },
        text: `Se registró el reembolso de $${pago.monto.toFixed(2)} MXN${projectTitle ? ` en "${projectTitle}"` : ''}.${cleanMotivo ? ` Motivo: ${cleanMotivo}` : ''}`,
        link: `/projects/${pago.proyectoId}`,
      });
    }

    return pago;
  }

  return {
    getSummary,
    listPayments,
    listWallets,
    listWithdrawals,
    getMyWallet,
    requestWithdrawal,
    approveWithdrawal,
    rejectWithdrawal,
    refundPayment,
  };
}
