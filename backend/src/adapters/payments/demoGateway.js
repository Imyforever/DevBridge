// Pasarela de pagos en modo demo (confirma sin salir de la app)
import { randomToken } from '../../utils/crypto.js';
import { badRequest } from '../../utils/errors.js';

export function createDemoGateway({ generateToken = randomToken } = {}) {
  return {
    mode: 'demo',

    async createCheckout(_project) {
      const sessionId = `demo_${generateToken(12)}`;
      return {
        mode: 'demo',
        sessionId,
        url: null,
      };
    },

    verifyWebhook() {
      throw badRequest('Pagos no configurados');
    },
  };
}
