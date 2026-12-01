// SSE en tiempo real usando un ticket de un solo uso (30 s) para no exponer el token en la URL
import { randomToken, timingSafeEqualStr } from '../utils/crypto.js';
import { rateLimited, unauthorized } from '../utils/errors.js';

const clients = new Map(); // id de conexión -> { res, user }
const tickets = new Map(); // ticket -> { user, expires }
let nextId = 1;

export const MAX_SSE_PER_USER = 5;
const MAX_PENDING_TICKETS = 5000;

export function issueTicket(user) {
  if (tickets.size >= MAX_PENDING_TICKETS) {
    const oldest = tickets.keys().next().value;
    if (oldest) tickets.delete(oldest);
  }
  const ticket = randomToken(24);
  tickets.set(ticket, { user, expires: Date.now() + 30_000 });
  return ticket;
}

setInterval(() => {
  const now = Date.now();
  for (const [t, v] of tickets) if (v.expires < now) tickets.delete(t);
}, 60_000).unref();

function userConnectionCount(userId) {
  let count = 0;
  for (const { user } of clients.values()) {
    if (user?.id === userId) count++;
  }
  return count;
}

export function subscribe(req, res, next) {
  const rawTicket = req.query?.ticket;
  if (typeof rawTicket !== 'string' || rawTicket.length < 16 || rawTicket.length > 128) {
    return next(unauthorized('Ticket de tiempo real inválido'));
  }

  let matchedKey = null;
  let entry = null;
  for (const [k, v] of tickets.entries()) {
    if (timingSafeEqualStr(k, rawTicket)) {
      matchedKey = k;
      entry = v;
      break;
    }
  }
  if (matchedKey) tickets.delete(matchedKey); // un solo uso

  if (!entry || entry.expires < Date.now()) {
    return next(unauthorized('Ticket de tiempo real inválido'));
  }

  if (entry.user?.id && userConnectionCount(entry.user.id) >= MAX_SSE_PER_USER) {
    return next(rateLimited('Has alcanzado el límite de conexiones en tiempo real abiertas'));
  }

  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-store',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    'X-Content-Type-Options': 'nosniff',
  });
  res.flushHeaders();
  const id = nextId++;
  clients.set(id, { res, user: entry.user });
  res.write(`event: ready\ndata: ${JSON.stringify({ connected: true })}\n\n`);
  const cleanup = () => {
    clearInterval(ping);
    clients.delete(id);
  };
  const ping = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      cleanup();
    }
  }, 25_000);
  ping.unref?.();
  req.on('close', cleanup);
}

/** Envía un evento a las conexiones abiertas de los usuarios indicados (por rol o id). */
export function push(event, data, to = {}) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const [id, { res, user }] of clients.entries()) {
    if (to.exclude && user.id === to.exclude) continue;
    const all = !to.roles && !to.userIds;
    if (all || to.roles?.includes(user.role) || to.userIds?.includes(user.id)) {
      try {
        res.write(payload);
      } catch {
        clients.delete(id);
      }
    }
  }
}

export const connectedCount = () => clients.size;
