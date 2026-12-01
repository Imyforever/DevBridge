// Pruebas unitarias de seguridad, contrato API y reglas de negocio (sin base de datos, con repositorios en memoria).
// Ejecutar: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.NEO4J_URI ??= 'neo4j+s://example.databases.neo4j.io';
process.env.NEO4J_USER ??= 'neo4j';
process.env.NEO4J_PASSWORD ??= 'test';
process.env.JWT_SECRET ??= 'x'.repeat(48);

const S = await import('../src/controllers/schemas.js');
const { createAnalyticsService, estimate } = await import('../src/services/analyticsService.js');
const { createAuthService } = await import('../src/services/authService.js');
const { createUserService, MAX_CV_BYTES } = await import('../src/services/userService.js');
const { createProjectService } = await import('../src/services/projectService.js');
const { createTicketService } = await import('../src/services/ticketService.js');
const { createCollabService } = await import('../src/services/collabService.js');
const { createNotifier } = await import('../src/services/notifier.js');
const { createUserController } = await import('../src/controllers/userController.js');
const { normalizeUserRoles } = await import('../src/policies/roles.js');
const { redact, assertCanView } = await import('../src/policies/projectPolicy.js');
const { createDemoGateway } = await import('../src/adapters/payments/demoGateway.js');
const { createStripeGateway } = await import('../src/adapters/payments/stripeGateway.js');
const {
  createInMemoryFileStorage,
  createLocalFileStorage,
  assertSafePdfKey,
} = await import('../src/adapters/storage/localFileStorage.js');
const {
  createUrlTokenService,
  deriveUrlTokenSecret,
} = await import('../src/security/urlTokens.js');
const {
  signAccessToken,
  verifyAccessToken,
  requireCsrfHeader,
  requireRole,
  rejectParameterPollution,
} = await import('../src/middlewares/auth.js');
const { errorHandler } = await import('../src/middlewares/errorHandler.js');
const { sha256, randomToken, timingSafeEqualStr } = await import('../src/utils/crypto.js');
const { issueTicket, subscribe, push, MAX_SSE_PER_USER } = await import('../src/sse/hub.js');
const {
  ERROR_CODES,
  HttpError,
  validate,
  notFound,
  unauthorized,
  forbidden,
  badRequest,
  conflict,
  rateLimited,
  linkInvalid,
  linkExpired,
  pendingApproval,
  fileInvalid,
  fileTooLarge,
  dbUnavailable,
} = await import('../src/utils/errors.js');
const { writeTx } = await import('../src/config/neo4j.js');
const PQ = await import('../src/cypher/projects.js');
const AQ = await import('../src/cypher/analytics.js');
const TQ = await import('../src/cypher/tickets.js');
const NQ = await import('../src/cypher/notifications.js');
const UQ = await import('../src/cypher/users.js');
const AuthQ = await import('../src/cypher/auth.js');
const CQ = await import('../src/cypher/collab.js');

// Dobles en memoria para las pruebas del servicio de autenticación
function createInMemoryAuthDeps() {
  const users = new Map([
    ['u1', { id: 'u1', name: 'Cliente Uno', email: 'c1@x.com', role: 'CLIENT', roles: ['CLIENT'], status: 'APPROVED', skills: [] }],
    ['u2', { id: 'u2', name: 'Dual User', email: 'u2@x.com', role: 'CLIENT', roles: ['CLIENT', 'DEVELOPER'], status: 'APPROVED', skills: [{ name: 'React', level: 4 }] }],
  ]);
  const sessions = new Map([
    ['s1', { id: 's1', userId: 'u1', activeRole: 'CLIENT', revoked: false }],
    ['s2', { id: 's2', userId: 'u2', activeRole: 'CLIENT', revoked: false }],
  ]);
  const userRepo = {
    async findById(id) {
      return users.get(id) ?? null;
    },
    async findByEmail(email) {
      for (const u of users.values()) {
        if (u.email === email.toLowerCase()) return u;
      }
      return null;
    },
    async create(data) {
      const id = `u_${users.size + 1}`;
      const created = {
        id,
        name: data.name,
        email: data.email.toLowerCase(),
        role: data.role,
        roles: [data.role],
        status: data.status ?? (data.role === 'DEVELOPER' ? 'PENDING' : 'APPROVED'),
        company: data.company ?? null,
        bio: data.bio ?? null,
      };
      users.set(id, created);
      return created;
    },
  };
  const sessionRepo = {
    async create({ userId, activeRole }) {
      const id = `s_${sessions.size + 1}`;
      sessions.set(id, { id, userId, activeRole, revoked: false });
      return { id };
    },
    async setRole({ userId, sessionId, role }) {
      const s = sessions.get(sessionId);
      if (!s || s.userId !== userId || s.revoked) return null;
      s.activeRole = role;
      return { id: s.id };
    },
  };
  return { users, sessions, userRepo, sessionRepo, authService: createAuthService({ userRepo, sessionRepo }) };
}

// Auxiliar para invocar errorHandler en memoria y capturar { statusCode, body }
function runErrorHandler(err) {
  let statusCode = 200;
  let jsonBody = null;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      jsonBody = payload;
      return this;
    },
  };
  errorHandler(err, {}, res, () => {});
  return { statusCode, body: jsonBody };
}

test('la contraseña exige 8+ caracteres con letras y números', () => {
  assert.equal(S.password.safeParse('corta1').success, false);
  assert.equal(S.password.safeParse('solotexto').success, false);
  assert.equal(S.password.safeParse('12345678').success, false);
  assert.equal(S.password.safeParse('Segura123').success, true);
});

test('los entregables solo aceptan enlaces http(s) a dominios reales', () => {
  const ok = (url) => S.deliverableSchema.safeParse({ url }).success;
  assert.equal(ok('https://github.com/equipo/repo'), true);
  assert.equal(ok('javascript:alert(1)'), false);
  assert.equal(ok('data:text/html,<script>'), false);
  assert.equal(ok('http://localhost:3000'), false);
});

test('el registro no permite crear administradores', () => {
  const r = S.registerSchema.safeParse({ name: 'Eva', email: 'eva@x.com', password: 'Segura123', role: 'ADMIN' });
  assert.equal(r.success, false);
});

test('switchRoleSchema valida únicamente los roles CLIENT, DEVELOPER y ADMIN', () => {
  assert.equal(S.switchRoleSchema.safeParse({ role: 'CLIENT' }).success, true);
  assert.equal(S.switchRoleSchema.safeParse({ role: 'DEVELOPER' }).success, true);
  assert.equal(S.switchRoleSchema.safeParse({ role: 'ADMIN' }).success, true);
  assert.equal(S.switchRoleSchema.safeParse({ role: 'SUPERUSER' }).success, false);
  assert.equal(S.switchRoleSchema.safeParse({}).success, false);
});

test('switchRole rechaza con 403 un rol no asignado al usuario (con repositorio en memoria)', async () => {
  const { authService, sessions } = createInMemoryAuthDeps();

  await assert.rejects(
    () => authService.switchRole({ id: 'u1', sid: 's1', role: 'CLIENT', roles: ['CLIENT'] }, 'DEVELOPER'),
    (e) => e.status === 403 && e.code === 'FORBIDDEN',
  );
  await assert.rejects(
    () => authService.switchRole({ id: 'u2', sid: 's2', role: 'DEVELOPER', roles: ['CLIENT', 'DEVELOPER'] }, 'ADMIN'),
    (e) => e.status === 403 && e.code === 'FORBIDDEN',
  );
  // También verifica contra el repositorio en memoria aunque reqUser no traiga roles precargados
  await assert.rejects(
    () => authService.switchRole({ id: 'u1', sid: 's1' }, 'ADMIN'),
    (e) => e.status === 403 && e.code === 'FORBIDDEN',
  );

  const switched = await authService.switchRole({ id: 'u2', sid: 's2', role: 'CLIENT', roles: ['CLIENT', 'DEVELOPER'] }, 'DEVELOPER');
  assert.equal(switched.user.role, 'DEVELOPER');
  assert.deepEqual(switched.user.roles, ['CLIENT', 'DEVELOPER']);
  assert.equal(sessions.get('s2').activeRole, 'DEVELOPER');

  const normalized = normalizeUserRoles({ id: 'u2', role: 'CLIENT', roles: ['CLIENT', 'DEVELOPER'] }, 'DEVELOPER');
  assert.equal(normalized.role, 'DEVELOPER');
  assert.deepEqual(normalized.roles, ['CLIENT', 'DEVELOPER']);
});

test('la comisión está acotada entre 5% y 50%', () => {
  assert.equal(S.approveSchema.safeParse({ commissionRate: 0.25 }).success, true);
  assert.equal(S.approveSchema.safeParse({ commissionRate: 0.9 }).success, false);
});

test('validate lanza 400 con code VALIDATION y detalle por campo', () => {
  assert.throws(
    () => validate(S.loginSchema, { email: 'no-es-correo' }),
    (e) => e.status === 400 && e.code === 'VALIDATION' && Array.isArray(e.details) && e.details.length > 0,
  );
});

test('el cotizador escala con funciones y urgencia', () => {
  const analyticsService = createAnalyticsService();
  const base = estimate({ type: 'web', features: [] });
  const more = analyticsService.estimate({ type: 'web', features: ['pagos', 'login'] });
  const urgent = analyticsService.estimate({ type: 'web', features: ['pagos', 'login'], urgency: 'urgente' });
  assert.ok(more.min > base.min);
  assert.ok(urgent.max > more.max);
  assert.ok(base.min < base.max);
});

test('el access token se firma y verifica, y rechaza tokens alterados', () => {
  const token = signAccessToken({ id: 'u1', role: 'CLIENT', name: 'Ana' }, 's1');
  const payload = verifyAccessToken(token);
  assert.equal(payload.sub, 'u1');
  assert.equal(payload.sid, 's1');
  assert.throws(() => verifyAccessToken(token.slice(0, -2) + 'xx'));
});

test('el middleware anti-CSRF exige el encabezado propio', () => {
  let err;
  requireCsrfHeader({ get: () => undefined }, {}, (e) => { err = e; });
  assert.equal(err.status, 403);
  assert.equal(err.code, 'FORBIDDEN');
  requireCsrfHeader({ get: () => '1' }, {}, (e) => { err = e; });
  assert.equal(err, undefined);
});

test('requireRole bloquea roles no permitidos', () => {
  let err;
  requireRole('ADMIN')({ user: { role: 'CLIENT' } }, {}, (e) => { err = e; });
  assert.equal(err.status, 403);
  assert.equal(err.code, 'FORBIDDEN');
});

test('los tokens son aleatorios, solo se guarda su hash y timingSafeEqualStr compara en tiempo constante', () => {
  const a = randomToken();
  const b = randomToken();
  assert.notEqual(a, b);
  assert.equal(sha256(a).length, 64);
  assert.equal(sha256(a), sha256(a));
  assert.equal(timingSafeEqualStr(a, a), true);
  assert.equal(timingSafeEqualStr(a, b), false);
  assert.equal(timingSafeEqualStr('corto', ' texto-mas-largo'), false);
});

test('el ticket de tiempo real es de un solo uso y respeta el límite de conexiones por usuario', () => {
  let closeFirst;
  const ticket = issueTicket({ id: 'u1', role: 'DEVELOPER' });
  const fakeRes = { set() {}, flushHeaders() {}, write() {} };
  const fakeReq = { query: { ticket }, on: (_, fn) => { closeFirst = fn; } };
  let firstErr = 'no-llamado';
  subscribe(fakeReq, fakeRes, (e) => { firstErr = e; });
  assert.equal(firstErr, 'no-llamado'); // primera vez: conecta
  let secondErr;
  subscribe(fakeReq, fakeRes, (e) => { secondErr = e; });
  assert.equal(secondErr.status, 401); // segunda vez: rechazado
  assert.equal(secondErr.code, 'UNAUTHORIZED');
  closeFirst?.();

  // Verifica límite de conexiones simultáneas por usuario (MAX_SSE_PER_USER)
  const closers = [];
  for (let i = 0; i < MAX_SSE_PER_USER; i++) {
    const tk = issueTicket({ id: 'u-flood', role: 'CLIENT' });
    let err;
    subscribe(
      { query: { ticket: tk }, on: (_, fn) => closers.push(fn) },
      fakeRes,
      (e) => { err = e; },
    );
    assert.equal(err, undefined);
  }
  const extraTicket = issueTicket({ id: 'u-flood', role: 'CLIENT' });
  let limitErr;
  subscribe({ query: { ticket: extraTicket }, on() {} }, fakeRes, (e) => { limitErr = e; });
  assert.equal(limitErr.status, 429);
  assert.equal(limitErr.code, 'RATE_LIMIT');
  for (const c of closers) c();
});

test('se rechazan las contraseñas más comunes aunque cumplan el formato', () => {
  assert.equal(S.password.safeParse('Password123').success, false);
  assert.equal(S.password.safeParse('admin123').success, false);
  assert.equal(S.password.safeParse('MiCafe2026!').success, true);
});

test('push excluye al usuario en to.exclude aunque coincida por rol', () => {
  const receivedA = [];
  const receivedB = [];
  let closeA;
  let closeB;
  const tA = issueTicket({ id: 'adm1', role: 'ADMIN' });
  const tB = issueTicket({ id: 'adm2', role: 'ADMIN' });
  subscribe({ query: { ticket: tA }, on: (_, fn) => { closeA = fn; } }, { set() {}, flushHeaders() {}, write: (m) => receivedA.push(m) }, () => {});
  subscribe({ query: { ticket: tB }, on: (_, fn) => { closeB = fn; } }, { set() {}, flushHeaders() {}, write: (m) => receivedB.push(m) }, () => {});
  push('project:update', { id: 'p1' }, { roles: ['ADMIN'], exclude: 'adm1' });
  closeA?.();
  closeB?.();
  assert.equal(receivedA.some((m) => m.includes('project:update')), false);
  assert.equal(receivedB.some((m) => m.includes('project:update')), true);
});

test('claim rechaza el 4o proyecto activo con repositorio en memoria (sin BD)', async () => {
  const developers = new Set(['dev1']);
  const projects = new Map([
    ['p1', { id: 'p1', title: 'P1', phase: 'PUBLICADO', devId: null, clientId: 'c1' }],
    ['p2', { id: 'p2', title: 'P2', phase: 'PUBLICADO', devId: null, clientId: 'c1' }],
    ['p3', { id: 'p3', title: 'P3', phase: 'PUBLICADO', devId: null, clientId: 'c1' }],
    ['p4', { id: 'p4', title: 'P4', phase: 'PUBLICADO', devId: null, clientId: 'c1' }],
  ]);

  const projectRepo = {
    async getActiveClaims(devId) {
      if (!developers.has(devId)) return null;
      const active = [...projects.values()].filter(
        (p) => p.devId === devId && ['DESARROLLO', 'QA'].includes(p.phase),
      ).length;
      return { devId, status: 'APPROVED', active };
    },
    async claim({ id, devId }) {
      const p = projects.get(id);
      if (!p || p.phase !== 'PUBLICADO' || p.devId) return null;
      p.devId = devId;
      return { id: p.id };
    },
    async movePhase({ id, to }) {
      const p = projects.get(id);
      if (!p) return null;
      const from = p.phase;
      p.phase = to;
      return { from, to };
    },
    async checkTransition({ id }) {
      const p = projects.get(id);
      return p ? { from: p.phase, allowed: false } : null;
    },
    async getParties(id) {
      const p = projects.get(id);
      return p ? { clientId: p.clientId, devId: p.devId, title: p.title } : null;
    },
    inTx(fn) {
      return fn(this);
    },
  };

  const projectService = createProjectService({ projectRepo });

  await projectService.claim('p1', 'dev1');
  await projectService.claim('p2', 'dev1');
  await projectService.claim('p3', 'dev1');

  // El 4o reclamo propio debe ser rechazado con 400
  await assert.rejects(
    () => projectService.claim('p4', 'dev1'),
    (e) => e.status === 400 && /3 proyectos activos/.test(e.message),
  );
  assert.equal(projects.get('p4').devId, null);
  assert.equal(projects.get('p4').phase, 'PUBLICADO');
});

test('traceTicket responde 403 para un desarrollador ajeno con repositorio en memoria', async () => {
  const traces = new Map([
    [
      't1',
      {
        ticket: { id: 't1', title: 'Error en login', severity: 'ALTA', status: 'ABIERTO' },
        raisedIn: { key: 'QA', name: 'Control de calidad' },
        project: { id: 'p1', title: 'Sistema de pedidos' },
        client: { id: 'c1', name: 'Mariana' },
        developer: { id: 'dev-asignado', name: 'Luis' },
        deliverables: [],
      },
    ],
  ]);

  const ticketRepo = {
    async trace(id) {
      return traces.get(id) ?? null;
    },
  };

  const ticketService = createTicketService({ ticketRepo });

  await assert.rejects(
    () => ticketService.traceTicket('t1', { id: 'dev-ajeno', role: 'DEVELOPER' }),
    (e) => e.status === 403 && e.code === 'FORBIDDEN',
  );

  const ownTrace = await ticketService.traceTicket('t1', { id: 'dev-asignado', role: 'DEVELOPER' });
  assert.equal(ownTrace.ticket.id, 't1');

  const adminTrace = await ticketService.traceTicket('t1', { id: 'admin1', role: 'ADMIN' });
  assert.equal(adminTrace.project.id, 'p1');
});

test('demoGateway y stripeGateway cumplen la misma interfaz { mode, createCheckout(project) }', async () => {
  const demoGateway = createDemoGateway({ generateToken: () => 'tok123' });
  const stripeGateway = createStripeGateway({
    appUrl: 'https://devbridge.mx',
    webhookSecret: 'whsec_test',
    stripe: {
      checkout: {
        sessions: {
          async create(params) {
            assert.equal(params.currency, 'mxn');
            assert.equal(params.line_items[0].price_data.unit_amount, 3800000);
            return { id: 'cs_test_123', url: 'https://checkout.stripe.com/pay/cs_test_123' };
          },
        },
      },
      webhooks: {
        constructEvent() {
          return { type: 'checkout.session.completed', data: { object: { id: 'cs_test_123', payment_status: 'paid' } } };
        },
      },
    },
  });

  // Ambos cumplen el mismo contrato PaymentGateway
  for (const gw of [demoGateway, stripeGateway]) {
    assert.equal(typeof gw.mode, 'string');
    assert.equal(typeof gw.createCheckout, 'function');
  }
  assert.equal(demoGateway.mode, 'demo');
  assert.equal(stripeGateway.mode, 'stripe');

  const sampleProject = { id: 'p1', title: 'Sistema Web', amount: 38000 };
  const demoCheckout = await demoGateway.createCheckout(sampleProject);
  const stripeCheckout = await stripeGateway.createCheckout(sampleProject);

  assert.deepEqual(demoCheckout, { mode: 'demo', sessionId: 'demo_tok123', url: null });
  assert.deepEqual(stripeCheckout, {
    mode: 'stripe',
    sessionId: 'cs_test_123',
    url: 'https://checkout.stripe.com/pay/cs_test_123',
  });

  // Sustitución transparente (LSP) en collabService con repositorio en memoria
  const makeCollabRepo = () => ({
    paid: false,
    async getCheckoutProject(id) {
      return { id, clientId: 'c1', amount: 38000, title: 'Sistema Web', paid: this.paid, phase: 'ENTREGADO' };
    },
    async createPayment({ sessionId, provider }) {
      return { sessionId, provider, amount: 38000, title: 'Sistema Web' };
    },
    async confirmPayment(sessionId) {
      this.paid = true;
      return { projectId: 'p1', title: 'Sistema Web', clientId: 'c1', sessionId };
    },
  });

  const repoDemo = makeCollabRepo();
  const resDemo = await createCollabService({ collabRepo: repoDemo, paymentGateway: demoGateway }).startCheckout('p1', 'c1');
  assert.deepEqual(resDemo, { mode: 'demo' });
  assert.equal(repoDemo.paid, true);

  const repoStripe = makeCollabRepo();
  const resStripe = await createCollabService({ collabRepo: repoStripe, paymentGateway: stripeGateway }).startCheckout('p1', 'c1');
  assert.deepEqual(resStripe, { mode: 'stripe', url: 'https://checkout.stripe.com/pay/cs_test_123' });
  assert.equal(repoStripe.paid, false);
});

test('redact oculta budget al desarrollador y netPay al cliente', () => {
  const sample = {
    id: 'p1',
    title: 'Portal Inmobiliario',
    budget: 60000,
    commissionRate: 0.25,
    netPay: 45000,
    client: { id: 'c1' },
    developer: { id: 'd1' },
    phase: { key: 'DESARROLLO' },
  };

  const forDev = redact(sample, { id: 'd1', role: 'DEVELOPER' });
  assert.equal('budget' in forDev, false);
  assert.equal('commissionRate' in forDev, false);
  assert.equal(forDev.netPay, 45000);

  const forClient = redact(sample, { id: 'c1', role: 'CLIENT' });
  assert.equal('netPay' in forClient, false);
  assert.equal('commissionRate' in forClient, false);
  assert.equal(forClient.budget, 60000);

  const forAdmin = redact(sample, { id: 'a1', role: 'ADMIN' });
  assert.equal(forAdmin.budget, 60000);
  assert.equal(forAdmin.netPay, 45000);
  assert.equal(forAdmin.commissionRate, 0.25);

  assert.doesNotThrow(() => assertCanView(sample, { id: 'd1', role: 'DEVELOPER' }));
  assert.throws(() => assertCanView(sample, { id: 'd2', role: 'DEVELOPER' }), (e) => e.status === 403);
});

// Pruebas de seguridad y contrato API

test('enlaces opacos (ref): válido, alterado, vencido y de otro usuario (con repos en memoria)', async () => {
  const derivedSecret = deriveUrlTokenSecret('mi-jwt-secreto-de-al-menos-32-caracteres-123');
  assert.equal(derivedSecret.length, 64);

  const urlTokens = createUrlTokenService({ secret: derivedSecret });
  const projectRepo = {
    async findById(id) {
      if (id !== 'proj-100') return null;
      return {
        id: 'proj-100',
        title: 'Sistema de Inventario',
        budget: 50000,
        commissionRate: 0.2,
        netPay: 40000,
        client: { id: 'client-1', name: 'Mariana' },
        developer: null,
        phase: { key: 'PUBLICADO', name: 'Publicado', order: 2 },
        skills: [{ name: 'React', minLevel: 3 }],
      };
    },
    async list() {
      return [await this.findById('proj-100')];
    },
  };

  const projectService = createProjectService({ projectRepo, urlTokens });
  const clientUser = { id: 'client-1', sub: 'client-1', role: 'CLIENT' };
  const otherUser = { id: 'client-2', sub: 'client-2', role: 'CLIENT' };

  // 1. Lista y detalle incluyen ref válido ligado al usuario
  const list = await projectService.listProjects(clientUser);
  assert.equal(list.length, 1);
  assert.equal(typeof list[0].ref, 'string');

  const byRef = await projectService.getProjectByRef(list[0].ref, clientUser);
  assert.equal(byRef.id, 'proj-100');
  assert.equal(byRef.title, 'Sistema de Inventario');
  assert.equal(typeof byRef.ref, 'string');
  assert.equal('netPay' in byRef, false); // redactado para CLIENT

  // 2. Token alterado -> 404 LINK_INVALID
  const tamperedRef = list[0].ref.slice(0, -3) + 'abc';
  await assert.rejects(
    () => projectService.getProjectByRef(tamperedRef, clientUser),
    (e) => e.status === 404 && e.code === ERROR_CODES.LINK_INVALID,
  );

  // Token malformado -> 404 LINK_INVALID
  await assert.rejects(
    () => projectService.getProjectByRef('no-es-un-jwt', clientUser),
    (e) => e.status === 404 && e.code === ERROR_CODES.LINK_INVALID,
  );

  // 3. Token de otro usuario (uid !== req.user.sub) -> 404 LINK_INVALID
  await assert.rejects(
    () => projectService.getProjectByRef(list[0].ref, otherUser),
    (e) => e.status === 404 && e.code === ERROR_CODES.LINK_INVALID,
  );

  // 4. Token vencido -> 410 LINK_EXPIRED
  const expiredRef = urlTokens.sign({ pid: 'proj-100', uid: 'client-1' }, { expiresIn: -10 });
  await assert.rejects(
    () => projectService.getProjectByRef(expiredRef, clientUser),
    (e) => e.status === 410 && e.code === ERROR_CODES.LINK_EXPIRED,
  );

  // 5. Bolsa (bounties, collaborative) y notificaciones también incluyen ref
  const analyticsService = createAnalyticsService({
    urlTokens,
    analyticsRepo: {
      async recommendedBounties() {
        return [{ project: { id: 'proj-100', title: 'Sistema de Inventario', netPay: 40000 }, coverage: 100 }];
      },
      async collaborative() {
        return [{ project: { id: 'proj-100', title: 'Sistema de Inventario', netPay: 40000 }, score: 2 }];
      },
    },
  });
  const bounties = await analyticsService.recommendedBounties({ id: 'dev-1', role: 'DEVELOPER', status: 'APPROVED' });
  assert.equal(urlTokens.verify(bounties[0].project.ref, 'dev-1').pid, 'proj-100');

  const notifier = createNotifier({
    urlTokens,
    realtime: { push() {} },
    notificationRepo: {
      async listByUser() {
        return [{ notification: { id: 'n1', type: 'project:update', text: 'Cambio de fase', link: '/projects/proj-100' } }];
      },
    },
  });
  const notifs = await notifier.list('client-1');
  assert.ok(notifs[0].notification.ref);
  assert.equal(notifs[0].notification.link, `/proyecto/${notifs[0].notification.ref}`);
  assert.equal(urlTokens.verify(notifs[0].notification.ref, 'client-1').pid, 'proj-100');
});

test('aprobación de programadores: registro PENDING, 403 PENDING_APPROVAL al reclamar y aprobar/rechazar solo ADMIN', async () => {
  // 1. Registro como DEVELOPER nace en estado PENDING; como CLIENT nace en APPROVED
  const { authService } = createInMemoryAuthDeps();
  const regDev = await authService.register({
    name: 'Nuevo Dev',
    email: 'nuevodev@devbridge.mx',
    password: 'PasswordSegura123',
    role: 'DEVELOPER',
    bio: 'Desarrollador Node.js',
  });
  assert.equal(regDev.user.status, 'PENDING');
  assert.equal(regDev.user.hasCv, false);

  const regClient = await authService.register({
    name: 'Nueva Clienta',
    email: 'clienta@empresa.mx',
    password: 'PasswordSegura123',
    role: 'CLIENT',
  });
  assert.equal(regClient.user.status, 'APPROVED');

  // 2. Programador PENDING no puede reclamar proyectos ni consultar bolsa -> 403 PENDING_APPROVAL
  const usersDb = new Map([
    [
      'dev-pending',
      {
        id: 'dev-pending',
        name: 'Carlos Pendiente',
        email: 'carlos@devbridge.mx',
        role: 'DEVELOPER',
        roles: ['DEVELOPER'],
        status: 'PENDING',
        bio: 'Fullstack',
        skills: [{ name: 'React', level: 4 }],
      },
    ],
  ]);

  const userRepo = {
    async findById(id) {
      return usersDb.get(id) ?? null;
    },
    async listPendingDevelopers() {
      return [...usersDb.values()].filter((u) => u.role === 'DEVELOPER' && u.status === 'PENDING');
    },
    async setStatus(id, { status, reason }) {
      const u = usersDb.get(id);
      if (!u) return null;
      u.status = status;
      u.rejectionReason = reason;
      return u;
    },
  };

  const projectsDb = new Map([
    ['p1', { id: 'p1', title: 'Portal Web', phase: 'PUBLICADO', devId: null, clientId: 'c1' }],
  ]);

  const projectRepo = {
    async getActiveClaims(devId) {
      const u = usersDb.get(devId);
      if (!u) return null;
      return { devId, status: u.status, active: 0 };
    },
    async claim({ id, devId }) {
      const p = projectsDb.get(id);
      if (!p || p.phase !== 'PUBLICADO' || p.devId) return null;
      p.devId = devId;
      return { id: p.id };
    },
    async movePhase({ id, to }) {
      const p = projectsDb.get(id);
      const from = p.phase;
      p.phase = to;
      return { from, to };
    },
    inTx(fn) {
      return fn(this);
    },
  };

  const notifications = [];
  const auditEvents = [];
  const notifier = {
    async notify(payload) {
      notifications.push(payload);
    },
  };
  const auditService = {
    async audit(_req, action, target, detail) {
      auditEvents.push({ action, target, detail });
    },
  };

  const userService = createUserService({ userRepo, notifier });
  const projectService = createProjectService({ projectRepo, userRepo, notifier });
  const analyticsService = createAnalyticsService({
    userRepo,
    analyticsRepo: {
      async recommendedBounties() {
        return [];
      },
      async collaborative() {
        return [];
      },
      async skillGap() {
        return [];
      },
    },
  });

  // Intento de reclamar estando PENDING -> 403 PENDING_APPROVAL
  await assert.rejects(
    () => projectService.claim('p1', 'dev-pending'),
    (e) => e.status === 403 && e.code === ERROR_CODES.PENDING_APPROVAL,
  );
  // Intento de ver bolsa estando PENDING -> 403 PENDING_APPROVAL
  await assert.rejects(
    () => analyticsService.recommendedBounties({ id: 'dev-pending', role: 'DEVELOPER', status: 'PENDING' }),
    (e) => e.status === 403 && e.code === ERROR_CODES.PENDING_APPROVAL,
  );

  // 3. Aprobar y rechazar: solo ADMIN (CLIENT o DEVELOPER reciben 403 FORBIDDEN)
  await assert.rejects(
    () => userService.approveDeveloper('dev-pending', { id: 'c1', role: 'CLIENT' }),
    (e) => e.status === 403 && e.code === ERROR_CODES.FORBIDDEN,
  );
  await assert.rejects(
    () => userService.rejectDeveloper('dev-pending', { id: 'dev-pending', role: 'DEVELOPER' }, { reason: 'x' }),
    (e) => e.status === 403 && e.code === ERROR_CODES.FORBIDDEN,
  );
  await assert.rejects(
    () => userService.listPendingDevelopers({ id: 'c1', role: 'CLIENT' }),
    (e) => e.status === 403 && e.code === ERROR_CODES.FORBIDDEN,
  );

  // 4. Admin consulta pendientes, aprueba al desarrollador y este ya puede reclamar
  const adminUser = { id: 'admin-1', role: 'ADMIN', name: 'Admin' };
  const pendingList = await userService.listPendingDevelopers(adminUser);
  assert.equal(pendingList.length, 1);
  assert.equal(pendingList[0].id, 'dev-pending');
  assert.equal(pendingList[0].hasCv, false);

  const userController = createUserController({
    userService,
    collabService: {},
    notifier,
    auditService,
  });

  let controllerResponse = null;
  await userController.approveUser(
    { params: { id: 'dev-pending' }, user: adminUser },
    { json: (data) => { controllerResponse = data; } },
  );
  assert.equal(controllerResponse.status, 'APPROVED');
  assert.equal(notifications.some((n) => n.event === 'developer:approved'), true);
  assert.equal(auditEvents.some((a) => a.action === 'PROGRAMADOR_APROBADO'), true);

  // Ahora sí puede reclamar el proyecto p1
  await projectService.claim('p1', 'dev-pending');
  assert.equal(projectsDb.get('p1').devId, 'dev-pending');
  assert.equal(projectsDb.get('p1').phase, 'DESARROLLO');

  // 5. Admin rechaza con motivo -> status REJECTED, notificación y auditoría
  await userController.rejectUser(
    { params: { id: 'dev-pending' }, body: { reason: 'Falta portafolio verificable' }, user: adminUser },
    { json: (data) => { controllerResponse = data; } },
  );
  assert.equal(controllerResponse.status, 'REJECTED');
  assert.equal(notifications.some((n) => n.event === 'developer:rejected'), true);
  assert.equal(auditEvents.some((a) => a.action === 'PROGRAMADOR_RECHAZADO'), true);
});

test('CV en Sobre ti: rechaza no-PDF, >5MB, path traversal en id y descarga ajena con 404', async () => {
  const usersDb = new Map([
    [
      'dev-1',
      {
        id: 'dev-1',
        name: 'Sofía',
        email: 'sofia@devbridge.mx',
        role: 'DEVELOPER',
        roles: ['DEVELOPER'],
        status: 'APPROVED',
        bio: 'Especialista en datos',
        cvFile: null,
        cvName: null,
        cvUploadedAt: null,
      },
    ],
  ]);

  const userRepo = {
    async findById(id) {
      return usersDb.get(id) ?? null;
    },
    async getCv(id) {
      const u = usersDb.get(id);
      if (!u) return null;
      return { id: u.id, cvFile: u.cvFile, cvName: u.cvName, cvUploadedAt: u.cvUploadedAt };
    },
    async setCv(id, { cvFile, cvName }) {
      const u = usersDb.get(id);
      if (!u) return null;
      u.cvFile = cvFile;
      u.cvName = cvName;
      u.cvUploadedAt = '2026-11-09T12:00:00Z';
      return { ...u, hasCv: true };
    },
    async clearCv(id) {
      const u = usersDb.get(id);
      if (!u) return null;
      u.cvFile = null;
      u.cvName = null;
      u.cvUploadedAt = null;
      return { ...u, hasCv: false };
    },
  };

  const fileStorage = createInMemoryFileStorage();
  const userService = createUserService({ userRepo, fileStorage });

  // 1. Rechaza contenido que no empieza con %PDF- -> 400 FILE_INVALID
  await assert.rejects(
    () => userService.uploadCv('dev-1', Buffer.from('<html><script>alert(1)</script></html>'), 'malicioso.pdf'),
    (e) => e.status === 400 && e.code === ERROR_CODES.FILE_INVALID,
  );
  await assert.rejects(
    () => userService.uploadCv('dev-1', Buffer.alloc(0), 'vacio.pdf'),
    (e) => e.status === 400 && e.code === ERROR_CODES.FILE_INVALID,
  );

  // 2. Rechaza archivo > 5 MB -> 413 FILE_TOO_LARGE
  const hugeBuffer = Buffer.alloc(MAX_CV_BYTES + 1024, 0x41);
  hugeBuffer.write('%PDF-1.7\n', 0, 'ascii');
  await assert.rejects(
    () => userService.uploadCv('dev-1', hugeBuffer, 'pesado.pdf'),
    (e) => e.status === 413 && e.code === ERROR_CODES.FILE_TOO_LARGE,
  );

  // 3. Subida de PDF válido sanea X-File-Name, lo recorta a <= 100 chars y guarda con UUID
  const validPdf = Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF');
  const longDirtyName = `../../carpeta/${'Currículum_Vitae_Sofía_Euán_'.repeat(5)}.pdf`;
  const updatedUser = await userService.uploadCv('dev-1', validPdf, longDirtyName);
  assert.equal(updatedUser.hasCv, true);
  assert.ok(updatedUser.cvName.length <= 100);
  assert.ok(updatedUser.cvName.endsWith('.pdf'));
  assert.equal(updatedUser.cvName.includes('..'), false);
  assert.equal(updatedUser.cvName.includes('/'), false);
  assert.equal('cvFile' in updatedUser, false); // nunca expone la ruta interna

  // 4. Path traversal en :id y en el adaptador de almacenamiento -> rechazado
  for (const maliciousId of ['../../etc/passwd', '..\\windows\\win.ini', '../secret', 'dev-1/../../etc']) {
    await assert.rejects(
      () => userService.downloadCv(maliciousId, { id: 'admin-1', role: 'ADMIN' }),
      (e) => e.status === 400 && e.code === ERROR_CODES.VALIDATION,
    );
    assert.throws(
      () => assertSafePdfKey(maliciousId),
      (e) => e.status === 400 && e.code === ERROR_CODES.VALIDATION,
    );
  }
  const localAdapter = createLocalFileStorage();
  await assert.rejects(
    () => localAdapter.read('../../package.json'),
    (e) => e.status === 400 && e.code === ERROR_CODES.VALIDATION,
  );

  // 5. Descarga ajena -> 404 NOT_FOUND (ni otro desarrollador ni un cliente pueden descargarlo)
  await assert.rejects(
    () => userService.downloadCv('dev-1', { id: 'otro-usuario', role: 'CLIENT' }),
    (e) => e.status === 404 && e.code === ERROR_CODES.NOT_FOUND,
  );
  await assert.rejects(
    () => userService.downloadCv('dev-1', { id: 'dev-2', role: 'DEVELOPER' }),
    (e) => e.status === 404 && e.code === ERROR_CODES.NOT_FOUND,
  );

  // 6. El propio dueño y el ADMIN sí pueden descargarlo con encabezados seguros
  const ownerDownload = await userService.downloadCv('dev-1', { id: 'dev-1', role: 'DEVELOPER' });
  assert.deepEqual(ownerDownload.buffer, validPdf);

  const userController = createUserController({ userService, collabService: {}, notifier: {} });
  let headersSet = {};
  let statusSent = null;
  let bodySent = null;
  await userController.downloadUserCv(
    { params: { id: 'dev-1' }, user: { id: 'admin-1', role: 'ADMIN' } },
    {
      set(h) { headersSet = h; },
      status(s) { statusSent = s; return this; },
      send(b) { bodySent = b; },
    },
  );
  assert.equal(statusSent, 200);
  assert.equal(headersSet['Content-Type'], 'application/pdf');
  assert.match(headersSet['Content-Disposition'], /^attachment; filename=".*\.pdf"$/);
  assert.equal(headersSet['X-Content-Type-Options'], 'nosniff');
  assert.equal(headersSet['Cache-Control'], 'no-store');
  assert.deepEqual(bodySent, validPdf);

  // 7. Eliminar CV borra el archivo y limpia metadatos
  const afterDelete = await userService.deleteCv('dev-1');
  assert.equal(afterDelete.hasCv, false);
  assert.equal(afterDelete.cvName, null);
  assert.equal(fileStorage.files.size, 0);
});

test('formato de error { error, code } consistente en todos los casos del contrato API', () => {
  const cases = [
    [notFound('Proyecto'), 404, 'NOT_FOUND'],
    [unauthorized(), 401, 'UNAUTHORIZED'],
    [forbidden(), 403, 'FORBIDDEN'],
    [badRequest('Campo inválido', [{ campo: 'email', mensaje: 'Requerido' }]), 400, 'VALIDATION'],
    [conflict('Correo duplicado'), 409, 'CONFLICT'],
    [rateLimited(), 429, 'RATE_LIMIT'],
    [linkInvalid(), 404, 'LINK_INVALID'],
    [linkExpired(), 410, 'LINK_EXPIRED'],
    [pendingApproval(), 403, 'PENDING_APPROVAL'],
    [fileInvalid(), 400, 'FILE_INVALID'],
    [fileTooLarge(), 413, 'FILE_TOO_LARGE'],
    [dbUnavailable(), 503, 'DB_UNAVAILABLE'],
    [new Error('Fallo interno con detalle sensible'), 500, 'SERVER'],
  ];

  for (const [err, expectedStatus, expectedCode] of cases) {
    const { statusCode, body } = runErrorHandler(err);
    assert.equal(statusCode, expectedStatus);
    assert.equal(body.code, expectedCode);
    assert.equal(typeof body.error, 'string');
    assert.ok(body.error.length > 0);
    assert.equal('stack' in body, false);
    assert.equal(/Error \d{3}/.test(body.error), false);
  }

  // JSON malformado -> 400 VALIDATION
  const syntaxErr = Object.assign(new SyntaxError('Unexpected token'), { status: 400, body: '{bad' });
  const malformedRes = runErrorHandler(syntaxErr);
  assert.equal(malformedRes.statusCode, 400);
  assert.equal(malformedRes.body.code, 'VALIDATION');

  // Payload demasiado grande de body-parser -> 413 FILE_TOO_LARGE
  const entityLarge = Object.assign(new Error('request entity too large'), { type: 'entity.too.large', status: 413 });
  const largeRes = runErrorHandler(entityLarge);
  assert.equal(largeRes.statusCode, 413);
  assert.equal(largeRes.body.code, 'FILE_TOO_LARGE');
});

test('zod .strict() rechaza campos extra (Mass Assignment, ej. role en PATCH /users/me) y HPP', () => {
  // Intento de escalación de privilegios enviando role o status en PATCH /users/me
  assert.equal(S.userUpdateSchema.safeParse({ name: 'Ana', role: 'ADMIN' }).success, false);
  assert.equal(S.userUpdateSchema.safeParse({ name: 'Ana', status: 'APPROVED' }).success, false);
  assert.equal(S.userUpdateSchema.safeParse({ name: 'Ana', bio: 'Desarrolladora web' }).success, true);

  assert.throws(
    () => validate(S.userUpdateSchema, { name: 'Ana', role: 'ADMIN' }),
    (e) => e.status === 400 && e.code === 'VALIDATION',
  );

  // Otros esquemas críticos también son estrictos
  assert.equal(S.projectUpdateSchema.safeParse({ title: 'Nuevo título', paid: true }).success, false);
  assert.equal(S.ticketUpdateSchema.safeParse({ status: 'RESUELTO', clientId: 'otro' }).success, false);
  assert.equal(S.loginSchema.safeParse({ email: 'a@b.com', password: '123', isAdmin: true }).success, false);

  // HTTP Parameter Pollution (parámetros duplicados en req.query)
  let hppErr;
  rejectParameterPollution(
    { query: { role: ['CLIENT', 'ADMIN'] } },
    {},
    (e) => { hppErr = e; },
  );
  assert.equal(hppErr.status, 400);
  assert.equal(hppErr.code, 'VALIDATION');
});

test('consultas Cypher y writeTx contienen las invariantes de seguridad e integridad', () => {
  assert.equal(typeof writeTx, 'function');
  assert.match(PQ.MOVE_PHASE, /EXISTS\s*\{\s*\(from\)-\[:NEXT\|REWORK\|CANCEL\]->\(to\)\s*\}/);
  assert.match(PQ.ACTIVE_CLAIMS, /lastClaimAt\s*=\s*datetime\(\)/);
  assert.match(PQ.REVIEW_DELIVERABLE, /PENDIENTE/);
  assert.match(PQ.REVIEW_DELIVERABLE, /key:\s*'QA'/);
  assert.match(PQ.APPROVE_PROJECT, /WITH\s+a,\s*p/);
  assert.match(PQ.DELETE_PROJECT, /:Message/);
  assert.doesNotMatch(PQ.DELETE_PROJECT, /:Payment/);
  assert.doesNotMatch(UQ.DELETE_USER, /:Payment/);
  assert.equal('CREATE_PAYMENT' in CQ, false);
  assert.equal('CONFIRM_PAYMENT' in CQ, false);
  assert.equal('PROJECT_PAYMENTS' in CQ, false);
  assert.match(AQ.MATCH_DEVELOPERS, /OPTIONAL MATCH \(p\)-\[rq:REQUIRES\]->\(s:Skill\)/);
  assert.match(AQ.RECOMMENDED_BOUNTIES, /OPTIONAL MATCH \(p\)-\[rq:REQUIRES\]->\(s:Skill\)/);
  assert.match(TQ.TICKET_OWNERSHIP, /projectId/);
  assert.match(NQ.CREATE_NOTIFICATIONS, /\$exclude/);
  assert.match(NQ.CREATE_NOTIFICATIONS, /coalesce\(u\.roles,\s*\[u\.role\]\)/);
  assert.match(UQ.LIST_USERS, /coalesce\(u\.roles,\s*\[u\.role\]\)/);
  assert.match(UQ.DELETE_USER, /:Session/);
  assert.match(UQ.DELETE_USER, /:Notification/);
  assert.match(UQ.DELETE_USER, /:PasswordReset/);
  assert.match(UQ.ACTIVE_WORK, /PUBLICADO/);
  assert.match(UQ.ACTIVE_WORK, /ENTREGADO/);
  assert.match(AuthQ.REGISTER_FAILED_LOGIN, /lockedUntil\s*<=\s*datetime\(\)/);
  assert.match(AuthQ.CREATE_SESSION, /activeRole/);
  assert.match(AuthQ.ROTATE_SESSION, /activeRole/);
  assert.match(CQ.CHECKOUT_PROJECT, /IN_PHASE/);
  // Validación de entero en neighborhood Cypher
  assert.throws(() => AQ.neighborhood('1; MATCH (n) DETACH DELETE n'), (e) => e.status === 400);
});

test('ref de proyecto: los IDs van cifrados y no se ven al decodificar el JWT', async () => {
  const { createUrlTokenService } = await import('../src/security/urlTokens.js');
  const svc = createUrlTokenService({ secret: 'secreto-de-prueba-suficientemente-largo' });
  const pid = '11111111-2222-3333-4444-555555555555';
  const uid = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  const ref = svc.sign({ pid, uid });
  const decoded = Buffer.from(ref.split('.')[1], 'base64url').toString('utf8');
  assert.ok(!decoded.includes(pid) && !decoded.includes(uid));
  assert.deepEqual(svc.verify(ref, uid), { pid, uid });
  assert.throws(() => svc.verify(ref, 'otro-usuario'), (e) => e.code === 'LINK_INVALID');
});
