// Adaptador de eventos en tiempo real sobre el hub SSE
import * as defaultHub from '../sse/hub.js';

export function createRealtimeAdapter(hub = defaultHub) {
  return {
    push(event, data, to = {}) {
      return hub.push(event, data, to);
    },
    issueTicket(user) {
      return hub.issueTicket(user);
    },
    subscribe(req, res, next) {
      return hub.subscribe(req, res, next);
    },
    connectedCount() {
      return hub.connectedCount();
    },
  };
}
