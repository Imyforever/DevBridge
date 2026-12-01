// Pasarela de pagos con Stripe Checkout
import Stripe from 'stripe';
import { badRequest } from '../../utils/errors.js';

export function createStripeGateway({
  secretKey = '',
  webhookSecret = '',
  appUrl = 'http://localhost:5173',
  stripe = null,
} = {}) {
  const client = stripe ?? (secretKey ? new Stripe(secretKey) : null);
  const cleanAppUrl = appUrl.replace(/\/$/, '');

  return {
    mode: 'stripe',

    async createCheckout(project) {
      if (!client) throw badRequest('Pagos con Stripe no configurados');
      const amount = Number(project.amount ?? project.budget ?? 0);
      const session = await client.checkout.sessions.create({
        mode: 'payment',
        currency: 'mxn',
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'mxn',
              unit_amount: Math.round(amount * 100),
              product_data: { name: project.title },
            },
          },
        ],
        metadata: { projectId: project.id },
        success_url: project.ref
          ? `${cleanAppUrl}/proyecto/${encodeURIComponent(project.ref)}?pago=ok`
          : `${cleanAppUrl}/client?pago=ok`,
        cancel_url: project.ref
          ? `${cleanAppUrl}/proyecto/${encodeURIComponent(project.ref)}?pago=cancelado`
          : `${cleanAppUrl}/client?pago=cancelado`,
      });
      return {
        mode: 'stripe',
        sessionId: session.id,
        url: session.url,
      };
    },

    verifyWebhook(rawBody, signature) {
      if (!client) throw badRequest('Pagos no configurados');
      // Falla cerrado: con secreto vacío cualquiera podría firmar eventos falsos con HMAC de clave vacía
      if (!webhookSecret) throw badRequest('Webhook de pagos no configurado');
      let event;
      try {
        event = client.webhooks.constructEvent(rawBody, signature, webhookSecret);
      } catch {
        throw badRequest('Firma de webhook inválida');
      }
      const sessionObj = event.data?.object ?? {};
      return {
        type: event.type,
        sessionId: sessionObj.id ?? null,
        paid: event.type === 'checkout.session.completed' && sessionObj.payment_status === 'paid',
      };
    },
  };
}
