// Servicio de chat, reseñas de desarrolladores y pagos (pagos ahora en PostgreSQL tabla `pagos`)
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { assertIsParticipant } from '../policies/projectPolicy.js';

export function createCollabService({
  collabRepo,
  paymentGateway,
  financeRepo = null,
  projectRepo = null,
  dualTx = null,
  notifier = null,
  urlTokens = null,
} = {}) {
  async function participants(id, user) {
    const p = await collabRepo.getParticipants(id);
    if (!p) throw notFound('Proyecto');
    assertIsParticipant(p, user);
    return p;
  }

  async function listMessages(id, user) {
    await participants(id, user);
    return collabRepo.listMessages(id);
  }

  async function postMessage(id, user, text) {
    const p = await participants(id, user);
    const row = await collabRepo.createMessage({ id, userId: user.id, text });
    if (notifier?.notify) {
      await notifier.notify({
        event: 'message:new',
        data: { projectId: id, ...row },
        to: { userIds: [p.clientId, p.devId], roles: ['ADMIN'] },
        exclude: user.id,
        text: `${user.name} escribió en "${p.title}"`,
        link: `/projects/${id}`,
      });
    }
    return row;
  }

  async function rateDeveloper(id, clientId, { score, comment }) {
    const row = await collabRepo.rateDeveloper({ id, clientId, score, comment: comment ?? '' });
    if (!row) throw badRequest('Solo puedes calificar una vez, cuando el proyecto ya fue entregado');
    const p = await collabRepo.getParticipants(id);
    if (p && notifier?.notify) {
      await notifier.notify({
        event: 'rating:new',
        data: { projectId: id, score },
        to: { userIds: [p.devId] },
        text: `Recibiste una calificación de ${score}/5 en "${p.title}"`,
        link: '/dev',
      });
    }
    return row;
  }

  const projectRating = (id) => collabRepo.getProjectRating(id);
  const devReviews = (devId) => collabRepo.listDevReviews(devId);
  const projectPayments = (id) =>
    financeRepo?.listProjectPayments ? financeRepo.listProjectPayments(id) : collabRepo.listProjectPayments(id);

  async function confirmPayment(sessionId) {
    let row = null;

    if (financeRepo) {
      const executeConfirm = async ({ pg, neoProjectRepo }) => {
        const confirmed = await financeRepo.confirmPayment(sessionId, pg);
        if (!confirmed) return null; // webhook repetido -> idempotente

        let neoRow = null;
        if (neoProjectRepo?.markPaid) {
          neoRow = await neoProjectRepo.markPaid(confirmed.projectId);
        }

        // Si el proyecto ya está ENTREGADO, liquida automáticamente la billetera del desarrollador
        const shouldLiquidate = neoProjectRepo?.markPaid ? neoRow?.phase === 'ENTREGADO' : true;
        if (shouldLiquidate && financeRepo.liquidateProject) {
          await financeRepo.liquidateProject(confirmed.projectId, pg);
        }

        return {
          projectId: confirmed.projectId,
          clientId: confirmed.clientId,
          title: neoRow?.title ?? confirmed.title,
        };
      };

      if (dualTx && projectRepo?.withNeo) {
        row = await dualTx(
          ({ pg, neo }) => executeConfirm({ pg, neoProjectRepo: projectRepo.withNeo(neo) }),
          { target: `pago:${sessionId}` },
        );
      } else {
        row = await executeConfirm({ pg: null, neoProjectRepo: projectRepo });
      }
    } else {
      row = await collabRepo.confirmPayment(sessionId);
    }

    if (!row) return; // ya estaba confirmado (webhook repetido): idempotente
    if (notifier?.notify) {
      await notifier.notify({
        event: 'project:paid',
        data: { id: row.projectId },
        to: { roles: ['ADMIN'], userIds: [row.clientId] },
        text: `Pago recibido: "${row.title}"`,
        link: `/projects/${row.projectId}`,
      });
    }
  }

  async function startCheckout(id, clientId) {
    let project = { id, title: 'Proyecto', amount: 0 };
    if (collabRepo.getCheckoutProject) {
      const found = await collabRepo.getCheckoutProject(id);
      if (!found) throw notFound('Proyecto');
      if (found.clientId !== clientId) throw forbidden();
      if (found.phase !== 'ENTREGADO') throw badRequest('Solo puedes pagar tus proyectos ya entregados y sin pagar');
      if (found.paid) throw badRequest('Este proyecto ya está pagado');
      const ref = urlTokens?.sign ? urlTokens.sign({ pid: id, uid: clientId }) : null;
      project = { id, ...found, ...(ref ? { ref } : {}) };
    }

    const checkout = await paymentGateway.createCheckout(project);
    const provider = checkout.mode ?? paymentGateway.mode;

    if (financeRepo?.createPayment) {
      const created = await financeRepo.createPayment({
        proyectoId: id,
        clienteId: clientId,
        proveedor: provider,
        sessionId: checkout.sessionId,
        monto: project.amount,
        moneda: 'MXN',
      });
      if (!created) throw badRequest('Ya existe una sesión de pago con ese identificador');
    } else {
      const row = await collabRepo.createPayment({
        id,
        clientId,
        sessionId: checkout.sessionId,
        provider,
      });
      if (!row) throw badRequest('Solo puedes pagar tus proyectos ya entregados y sin pagar');
    }

    if (provider === 'demo') {
      await confirmPayment(checkout.sessionId);
      return { mode: 'demo' };
    }
    return { mode: provider, url: checkout.url };
  }

  async function handleStripeWebhook(rawBody, signature) {
    if (!paymentGateway?.verifyWebhook) throw badRequest('Pagos no configurados');
    const event = paymentGateway.verifyWebhook(rawBody, signature);
    if (event.paid && event.sessionId) {
      await confirmPayment(event.sessionId);
    }
  }

  return {
    listMessages,
    postMessage,
    rateDeveloper,
    projectRating,
    devReviews,
    projectPayments,
    startCheckout,
    confirmPayment,
    handleStripeWebhook,
  };
}
