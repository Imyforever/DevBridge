// Pruebas unitarias en memoria para PostgreSQL + Neo4j Enterprise, retiros, liquidación idempotente,
// mapeo SQLSTATE -> 409, dualTx, bloqueo optimista, roles de endpoints nuevos y respaldos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.NEO4J_URI ??= 'bolt://127.0.0.1:7687';
process.env.NEO4J_USER ??= 'devbridge_app';
process.env.NEO4J_PASSWORD ??= 'test_pass';
process.env.JWT_SECRET ??= 'x'.repeat(48);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const { createTxRunner, parsePgDisplayInfo, resolveSslConfig } = await import('../src/config/postgres.js');
const { createDualTx } = await import('../src/config/dualTx.js');
const { createFinanceService } = await import('../src/services/financeService.js');
const { createProjectService } = await import('../src/services/projectService.js');
const { createCollabService } = await import('../src/services/collabService.js');
const { createTicketService } = await import('../src/services/ticketService.js');
const { createBackupService, buildCypherExport } = await import('../src/services/backupService.js');
const { createFinanceController } = await import('../src/controllers/financeController.js');
const { createBackupController } = await import('../src/controllers/backupController.js');
const { createAuditRepository } = await import('../src/repositories/auditRepository.js');
const { createRouter } = await import('../src/routes/index.js');
const { signAccessToken, authenticate, requireRole } = await import('../src/middlewares/auth.js');
const { errorHandler } = await import('../src/middlewares/errorHandler.js');
const { ERROR_CODES, mapPgError, insufficientBalance, withdrawalAlreadyResolved, notFound, conflict } = await import(
  '../src/utils/errors.js'
);
const S = await import('../src/controllers/schemas.js');

// Auxiliar para probar errorHandler en memoria
function runErrorHandler(err) {
  let statusCode = 200;
  let body = null;
  errorHandler(
    err,
    {},
    {
      status(code) {
        statusCode = code;
        return this;
      },
      json(payload) {
        body = payload;
        return this;
      },
    },
    () => {},
  );
  return { statusCode, body };
}

// Auxiliar para simular almacenamiento contable en memoria con la misma semántica que PostgreSQL
function createInMemoryFinanceStore() {
  const wallets = new Map([['dev-1', { desarrolladorId: 'dev-1', nombre: 'Luis Chan', email: 'luis@devbridge.mx', saldo: 1000, actualizadoEn: '2026-11-30T10:00:00.000Z' }]]);
  const projectsFin = new Map([
    [
      'proj-1',
      {
        proyectoId: 'proj-1',
        clienteId: 'cli-1',
        desarrolladorId: 'dev-1',
        titulo: 'Sistema Cafetería',
        presupuesto: 10000,
        comisionPct: 0.2,
        pagoNeto: 8000,
        estado_pago: 'PENDIENTE',
        liquidado: false,
      },
    ],
  ]);
  const payments = new Map();
  const movements = [];
  const withdrawals = new Map();
  let seq = 1;

  const financeRepo = {
    async upsertUser() {
      return {};
    },
    async getProjectFin(proyectoId) {
      return projectsFin.get(proyectoId) ?? null;
    },
    async createPayment({ proyectoId, clienteId, proveedor, sessionId, monto, moneda = 'MXN' }) {
      if (payments.has(sessionId)) return null;
      const row = {
        id: `pay-${seq++}`,
        proyectoId,
        clienteId,
        proveedor,
        sessionId,
        monto,
        moneda,
        estado: 'PENDIENTE',
        creadoEn: new Date().toISOString(),
        pagadoEn: null,
      };
      payments.set(sessionId, row);
      return row;
    },
    async confirmPayment(sessionId) {
      const p = payments.get(sessionId);
      if (!p || p.estado === 'PAGADO') return null;
      p.estado = 'PAGADO';
      p.pagadoEn = new Date().toISOString();
      const pf = projectsFin.get(p.proyectoId);
      if (pf) pf.estado_pago = 'PAGADO';
      return {
        pagoId: p.id,
        projectId: p.proyectoId,
        clientId: p.clienteId,
        title: pf?.titulo ?? 'Proyecto',
        liquidado: Boolean(pf?.liquidado),
      };
    },
    async refundPayment({ pagoId }) {
      const p = [...payments.values()].find((item) => item.id === pagoId);
      if (!p) throw notFound('Registro financiero');
      if (p.estado !== 'PAGADO') {
        throw conflict('Solo se pueden reembolsar pagos confirmados (estado PAGADO)');
      }
      p.estado = 'REEMBOLSADO';
      const pf = projectsFin.get(p.proyectoId);
      if (pf) pf.estado_pago = 'REEMBOLSADO';
      return {
        id: p.id,
        proyectoId: p.proyectoId,
        clienteId: p.clienteId,
        proveedor: p.proveedor,
        monto: p.monto,
        moneda: p.moneda,
        estado: p.estado,
        creadoEn: p.creadoEn,
        pagadoEn: p.pagadoEn,
      };
    },
    async listPayments(estado = null) {
      return [...payments.values()]
        .filter((p) => !estado || p.estado === estado)
        .map((p) => ({
          id: p.id,
          proyectoId: p.proyectoId,
          proyectoTitulo: projectsFin.get(p.proyectoId)?.titulo ?? 'Proyecto',
          clienteNombre: 'Mariana López',
          monto: p.monto,
          moneda: p.moneda,
          estado: p.estado,
          proveedor: p.proveedor,
          creadoEn: p.creadoEn,
          pagadoEn: p.pagadoEn,
        }));
    },
    async getSummary() {
      return {
        ingresos: 38000,
        comisiones: 9500,
        pagosPendientes: 70000,
        saldoBilleteras: [...wallets.values()].reduce((acc, w) => acc + w.saldo, 0),
        retirosPendientes: [...withdrawals.values()]
          .filter((r) => r.estado === 'SOLICITADO')
          .reduce((acc, r) => acc + r.monto, 0),
      };
    },
    async liquidateProject(proyectoId) {
      const pf = projectsFin.get(proyectoId);
      if (!pf) throw notFound('Proyecto financiero');
      const w = wallets.get(pf.desarrolladorId) ?? {
        desarrolladorId: pf.desarrolladorId,
        nombre: 'Dev',
        email: 'dev@x.com',
        saldo: 0,
        actualizadoEn: new Date().toISOString(),
      };
      wallets.set(pf.desarrolladorId, w);
      if (pf.liquidado) {
        return { liquidado: false, pagoNeto: pf.pagoNeto, saldoResultante: w.saldo };
      }
      w.saldo = Number((w.saldo + pf.pagoNeto).toFixed(2));
      pf.liquidado = true;
      movements.push({
        id: seq++,
        desarrolladorId: pf.desarrolladorId,
        tipo: 'ABONO',
        monto: pf.pagoNeto,
        saldoResultante: w.saldo,
        proyectoId,
        creadoEn: new Date().toISOString(),
      });
      return { liquidado: true, pagoNeto: pf.pagoNeto, saldoResultante: w.saldo };
    },
  };

  // Candado en memoria para simular SELECT ... FOR UPDATE sobre billeteras y retiros
  let lockChain = Promise.resolve();
  const withLock = (fn) => {
    const next = lockChain.then(fn, fn);
    lockChain = next.catch(() => {});
    return next;
  };

  const walletRepo = {
    async listWallets() {
      return [...wallets.values()];
    },
    async getDeveloperWallet(devId) {
      const w = wallets.get(devId);
      return {
        saldo: w?.saldo ?? 0,
        movimientos: movements
          .filter((m) => m.desarrolladorId === devId)
          .map(({ desarrolladorId: _d, ...rest }) => rest),
        retiros: [...withdrawals.values()]
          .filter((r) => r.desarrolladorId === devId)
          .map(({ desarrolladorId: _d, nombre: _n, resueltoPor: _rp, ...rest }) => rest),
      };
    },
    async listWithdrawals(estado = null) {
      return [...withdrawals.values()].filter((r) => !estado || r.estado === estado);
    },
    async requestWithdrawal({ desarrolladorId, monto }) {
      return withLock(async () => {
        const w = wallets.get(desarrolladorId) ?? { saldo: 0 };
        const pendiente = [...withdrawals.values()]
          .filter((r) => r.desarrolladorId === desarrolladorId && r.estado === 'SOLICITADO')
          .reduce((acc, r) => acc + r.monto, 0);
        if (monto > w.saldo - pendiente) {
          throw insufficientBalance();
        }
        const id = `ret-${seq++}`;
        const row = {
          id,
          desarrolladorId,
          nombre: w.nombre ?? 'Dev',
          monto,
          estado: 'SOLICITADO',
          nota: null,
          solicitadoEn: new Date().toISOString(),
          resueltoEn: null,
          resueltoPor: null,
        };
        withdrawals.set(id, row);
        return {
          id: row.id,
          monto: row.monto,
          estado: row.estado,
          nota: row.nota,
          solicitadoEn: row.solicitadoEn,
          resueltoEn: row.resueltoEn,
        };
      });
    },
    async resolveWithdrawal({ retiroId, adminId, aprobar, nota }) {
      return withLock(async () => {
        const r = withdrawals.get(retiroId);
        if (!r) throw notFound('Retiro');
        if (r.estado !== 'SOLICITADO') throw withdrawalAlreadyResolved();
        const w = wallets.get(r.desarrolladorId);
        if (aprobar) {
          if (!w || w.saldo < r.monto) throw insufficientBalance();
          w.saldo = Number((w.saldo - r.monto).toFixed(2));
          movements.push({
            id: seq++,
            desarrolladorId: r.desarrolladorId,
            tipo: 'RETIRO',
            monto: r.monto,
            saldoResultante: w.saldo,
            proyectoId: null,
            creadoEn: new Date().toISOString(),
          });
          r.estado = 'APROBADO';
        } else {
          r.estado = 'RECHAZADO';
        }
        r.nota = nota ?? r.nota;
        r.resueltoEn = new Date().toISOString();
        r.resueltoPor = adminId;
        return { ...r };
      });
    },
  };

  return { wallets, projectsFin, payments, movements, withdrawals, financeRepo, walletRepo };
}

test('retiros: saldo insuficiente, ya resuelto y 5 solicitudes simultáneas nunca dejan saldo negativo', async () => {
  const { wallets, financeRepo, walletRepo } = createInMemoryFinanceStore();
  const financeService = createFinanceService({ financeRepo, walletRepo });
  const dev = { id: 'dev-1', name: 'Luis Chan', email: 'luis@devbridge.mx', role: 'DEVELOPER', status: 'APPROVED' };
  const admin = { id: 'adm-1', name: 'Admin', role: 'ADMIN' };

  // 1. Solicitar más del saldo -> 409 SALDO_INSUFICIENTE
  await assert.rejects(
    () => financeService.requestWithdrawal(dev, { monto: 1500 }),
    (e) => e.status === 409 && e.code === ERROR_CODES.SALDO_INSUFICIENTE,
  );

  // 2. 5 retiros simultáneos de 400 MXN con saldo 1000 MXN -> solo 2 éxitos, 3 SALDO_INSUFICIENTE
  const outcomes = await Promise.allSettled(
    Array.from({ length: 5 }, () => financeService.requestWithdrawal(dev, { monto: 400 })),
  );
  const ok = outcomes.filter((o) => o.status === 'fulfilled');
  const failed409 = outcomes.filter(
    (o) => o.status === 'rejected' && o.reason.status === 409 && o.reason.code === ERROR_CODES.SALDO_INSUFICIENTE,
  );
  assert.equal(ok.length, 2);
  assert.equal(failed409.length, 3);

  // 3. Aprobar el primero descuenta 400 -> saldo 600; intentar aprobarlo otra vez -> 409 RETIRO_YA_RESUELTO
  const r1 = ok[0].value;
  const approved = await financeService.approveWithdrawal(r1.id, admin, 'SPEI #991');
  assert.equal(approved.estado, 'APROBADO');
  assert.equal(approved.nota, 'SPEI #991');
  assert.equal(wallets.get('dev-1').saldo, 600);

  await assert.rejects(
    () => financeService.approveWithdrawal(r1.id, admin, 'doble clic'),
    (e) => e.status === 409 && e.code === ERROR_CODES.RETIRO_YA_RESUELTO,
  );
  await assert.rejects(
    () => financeService.rejectWithdrawal(r1.id, admin, 'tarde'),
    (e) => e.status === 409 && e.code === ERROR_CODES.RETIRO_YA_RESUELTO,
  );

  // 4. Rechazar el segundo no altera el saldo
  const r2 = ok[1].value;
  const rejected = await financeService.rejectWithdrawal(r2.id, admin, 'CLABE inválida');
  assert.equal(rejected.estado, 'RECHAZADO');
  assert.equal(wallets.get('dev-1').saldo, 600);

  // 5. Desarrollador PENDING no puede consultar su billetera ni solicitar retiros -> 403 PENDING_APPROVAL
  const pendingDev = { id: 'dev-p', role: 'DEVELOPER', status: 'PENDING' };
  await assert.rejects(
    () => financeService.getMyWallet(pendingDev),
    (e) => e.status === 403 && e.code === ERROR_CODES.PENDING_APPROVAL,
  );
  await assert.rejects(
    () => financeService.requestWithdrawal(pendingDev, { monto: 100 }),
    (e) => e.status === 403 && e.code === ERROR_CODES.PENDING_APPROVAL,
  );
});

test('liquidación idempotente: abona una sola vez tanto si primero entrega y luego paga como viceversa', async () => {
  // Caso A: ya estaba ENTREGADO, luego llega el pago (confirmPayment)
  const storeA = createInMemoryFinanceStore();
  const startSaldoA = storeA.wallets.get('dev-1').saldo;
  const projectRepoA = {
    async markPaid(id) {
      return { projectId: id, title: 'Sistema Cafetería', clientId: 'cli-1', phase: 'ENTREGADO' };
    },
  };
  const collabServiceA = createCollabService({
    collabRepo: {
      async getCheckoutProject(id) {
        return { id, clientId: 'cli-1', amount: 10000, title: 'Sistema Cafetería', paid: false, phase: 'ENTREGADO' };
      },
    },
    paymentGateway: {
      mode: 'demo',
      async createCheckout() {
        return { mode: 'demo', sessionId: 'demo_sess_1', url: null };
      },
    },
    financeRepo: storeA.financeRepo,
    projectRepo: projectRepoA,
  });

  await collabServiceA.startCheckout('proj-1', 'cli-1');
  assert.equal(storeA.wallets.get('dev-1').saldo, startSaldoA + 8000);
  assert.equal(storeA.movements.length, 1);

  // Webhook duplicado y liquidación manual duplicada no abonan dos veces
  await collabServiceA.confirmPayment('demo_sess_1');
  const secondLiq = await storeA.financeRepo.liquidateProject('proj-1');
  assert.equal(secondLiq.liquidado, false);
  assert.equal(storeA.wallets.get('dev-1').saldo, startSaldoA + 8000);
  assert.equal(storeA.movements.length, 1);

  // Caso B: ya estaba PAGADO, luego el admin aprueba entregable (pasa a ENTREGADO)
  const storeB = createInMemoryFinanceStore();
  storeB.projectsFin.get('proj-1').estado_pago = 'PAGADO';
  const startSaldoB = storeB.wallets.get('dev-1').saldo;
  const projectRepoB = {
    inTx(fn) {
      return fn(this);
    },
    async reviewDeliverable({ id, status }) {
      return { deliverable: { id, status }, projectId: 'proj-1', paid: true };
    },
    async movePhase({ to }) {
      return { from: 'QA', to, version: 2 };
    },
    async getParties() {
      return { clientId: 'cli-1', devId: 'dev-1', title: 'Sistema Cafetería' };
    },
  };
  const projectServiceB = createProjectService({ projectRepo: projectRepoB, financeRepo: storeB.financeRepo });
  await projectServiceB.reviewDeliverable('deliv-1', 'adm-1', { approved: true, feedback: 'Excelente' });
  assert.equal(storeB.wallets.get('dev-1').saldo, startSaldoB + 8000);
  assert.equal(storeB.projectsFin.get('proj-1').liquidado, true);
});

test('mapeo de SQLSTATE de PostgreSQL a errores HTTP del contrato y reintentos en 40001/40P01', async () => {
  const cases = [
    [{ code: 'DB001', message: 'saldo insuficiente' }, 409, ERROR_CODES.SALDO_INSUFICIENTE],
    [{ code: 'DB002', message: 'ya resuelto' }, 409, ERROR_CODES.RETIRO_YA_RESUELTO],
    [{ code: 'DB004', message: 'no reembolsable' }, 409, ERROR_CODES.CONFLICT],
    [{ code: 'DB404', message: 'no existe' }, 404, ERROR_CODES.NOT_FOUND],
    [{ code: '22P02', message: 'invalid input syntax for type uuid' }, 400, ERROR_CODES.VALIDATION],
    [{ code: '22003', message: 'numeric value out of range' }, 400, ERROR_CODES.VALIDATION],
    [{ code: '55000', message: 'tabla append-only' }, 403, ERROR_CODES.FORBIDDEN],
    [{ code: '23505', message: 'duplicate key' }, 409, ERROR_CODES.CONFLICT],
    [{ code: '23514', constraint: 'billeteras_saldo_check', message: 'check' }, 409, ERROR_CODES.SALDO_INSUFICIENTE],
    [{ code: '40001', message: 'could not serialize access' }, 409, ERROR_CODES.CONFLICT],
    [{ code: '40P01', message: 'deadlock detected' }, 409, ERROR_CODES.CONFLICT],
    [{ code: '57014', message: 'statement timeout' }, 503, ERROR_CODES.DB_UNAVAILABLE],
  ];

  for (const [pgErr, expectedStatus, expectedCode] of cases) {
    const mapped = mapPgError(pgErr);
    assert.ok(mapped);
    assert.equal(mapped.status, expectedStatus);
    assert.equal(mapped.code, expectedCode);

    const handled = runErrorHandler(pgErr);
    assert.equal(handled.statusCode, expectedStatus);
    assert.equal(handled.body.code, expectedCode);
  }

  // Reintento automático de tx() ante 40001 y 40P01 (éxito en el 3er intento)
  let attempts = 0;
  const fakePool = {
    async connect() {
      return {
        async query(sql) {
          if (sql.startsWith('BEGIN') || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] };
          return { rows: [{ ok: true }] };
        },
        release() {},
      };
    },
  };
  const tx = createTxRunner(fakePool, { delayFn: async () => {} });
  const res = await tx(async () => {
    attempts += 1;
    if (attempts === 1) throw Object.assign(new Error('serialization'), { code: '40001' });
    if (attempts === 2) throw Object.assign(new Error('deadlock'), { code: '40P01' });
    return 'exito';
  });
  assert.equal(res, 'exito');
  assert.equal(attempts, 3);
});

test('dualTx: rollback en PostgreSQL cuando Neo4j falla y registro INCONSISTENCIA_DUAL si falla COMMIT de PG', async () => {
  const sqlLog = [];
  const auditEntries = [];

  const makeMockPool = ({ failOnCommit = false } = {}) => ({
    async connect() {
      return {
        async query(sql) {
          sqlLog.push(sql);
          if (sql === 'COMMIT' && failOnCommit) {
            throw new Error('Conexión perdida durante COMMIT');
          }
          return { rows: [] };
        },
        release() {},
      };
    },
  });

  // 1. Neo4j falla -> PostgreSQL hace ROLLBACK y NO registra INCONSISTENCIA_DUAL
  sqlLog.length = 0;
  const dualRollback = createDualTx({
    pgPool: makeMockPool(),
    neoWriteTx: async () => {
      throw new Error('Fallo simulado en Neo4j');
    },
    auditLog: async (entry) => auditEntries.push(entry),
  });
  await assert.rejects(() => dualRollback(async () => {}), /Fallo simulado en Neo4j/);
  assert.ok(sqlLog.some((s) => s.startsWith('BEGIN')));
  assert.ok(sqlLog.includes('ROLLBACK'));
  assert.equal(sqlLog.includes('COMMIT'), false);
  assert.equal(auditEntries.length, 0);

  // 2. Neo4j confirma pero COMMIT de PostgreSQL falla -> registra INCONSISTENCIA_DUAL
  sqlLog.length = 0;
  const dualInconsistent = createDualTx({
    pgPool: makeMockPool({ failOnCommit: true }),
    neoWriteTx: async (fn) => fn(async () => []),
    auditLog: async (entry) => auditEntries.push(entry),
  });
  await assert.rejects(
    () => dualInconsistent(async () => 'ok-neo', { target: 'proyecto:p1', userId: 'adm-1' }),
    /Conexión perdida durante COMMIT/,
  );
  assert.equal(auditEntries.length, 1);
  assert.equal(auditEntries[0].action, 'INCONSISTENCIA_DUAL');
  assert.equal(auditEntries[0].target, 'proyecto:p1');
});

test('bloqueo optimista en Neo4j: versión desactualizada responde 409 CONFLICTO_VERSION', async () => {
  let version = 3;
  const projectRepo = {
    async findById(id) {
      return {
        id,
        title: 'Portal Web',
        version,
        client: { id: 'c1' },
        phase: { key: 'SOLICITUD' },
      };
    },
    async update(_id, data) {
      if (data.version !== undefined && data.version !== version) return null;
      version += 1;
      return { id: 'p1', version };
    },
  };
  const projectService = createProjectService({ projectRepo });
  const client = { id: 'c1', role: 'CLIENT' };

  // Versión obsoleta (2 != 3) -> 409 CONFLICTO_VERSION
  await assert.rejects(
    () => projectService.updateProject('p1', client, { title: 'Edit viejo', version: 2 }),
    (e) => e.status === 409 && e.code === ERROR_CODES.CONFLICTO_VERSION,
  );

  // Versión actual (3) -> éxito e incrementa a 4
  const updated = await projectService.updateProject('p1', client, { title: 'Edit válido', version: 3 });
  assert.equal(updated.version, 4);
});

test('endpoints nuevos cumplen contrato API, validación Zod .strict() y autorización por rol', async () => {
  // 1. Esquemas Zod nuevos son estrictos
  assert.equal(S.withdrawalRequestSchema.safeParse({ monto: 500 }).success, true);
  assert.equal(S.withdrawalRequestSchema.safeParse({ monto: 0 }).success, false);
  assert.equal(S.withdrawalRequestSchema.safeParse({ monto: -10 }).success, false);
  assert.equal(S.withdrawalRequestSchema.safeParse({ monto: 500, estado: 'APROBADO' }).success, false);
  assert.equal(S.paymentsQuerySchema.safeParse({ estado: 'PAGADO' }).success, true);
  assert.equal(S.paymentsQuerySchema.safeParse({ estado: 'INVALIDO' }).success, false);
  assert.equal(S.withdrawalsQuerySchema.safeParse({ estado: 'SOLICITADO' }).success, true);
  assert.equal(S.withdrawalResolveSchema.safeParse({ nota: 'SPEI OK' }).success, true);
  assert.equal(S.withdrawalResolveSchema.safeParse({ nota: 'ok', extra: 1 }).success, false);

  // 2. Controladores de finanzas y respaldos devuelven las formas exactas del contrato
  const store = createInMemoryFinanceStore();
  const financeService = createFinanceService({ financeRepo: store.financeRepo, walletRepo: store.walletRepo });
  const financeController = createFinanceController({ financeService });

  const makeRes = () => {
    const out = { status: 200, body: null };
    return {
      out,
      res: {
        status(code) {
          out.status = code;
          return this;
        },
        json(payload) {
          out.body = payload;
          return this;
        },
      },
    };
  };

  // GET /api/finance/summary
  const sumCall = makeRes();
  await financeController.financeSummary({}, sumCall.res);
  assert.deepEqual(Object.keys(sumCall.out.body).sort(), [
    'comisiones',
    'ingresos',
    'pagosPendientes',
    'retirosPendientes',
    'saldoBilleteras',
  ]);

  // POST /api/me/withdrawals -> 201 { retiro }
  const reqCall = makeRes();
  await financeController.requestWithdrawal(
    { body: { monto: 250 }, user: { id: 'dev-1', name: 'Luis', email: 'luis@devbridge.mx', role: 'DEVELOPER', status: 'APPROVED' } },
    reqCall.res,
  );
  assert.equal(reqCall.out.status, 201);
  assert.equal(reqCall.out.body.retiro.monto, 250);
  assert.equal(reqCall.out.body.retiro.estado, 'SOLICITADO');

  // GET /api/me/wallet -> { saldo, movimientos, retiros }
  const walCall = makeRes();
  await financeController.getMyWallet({ user: { id: 'dev-1', role: 'DEVELOPER', status: 'APPROVED' } }, walCall.res);
  assert.equal(walCall.out.body.saldo, 1000);
  assert.equal(Array.isArray(walCall.out.body.movimientos), true);
  assert.equal(walCall.out.body.retiros.length, 1);

  // POST /api/admin/backups -> 202 { ids: [..] } y GET /api/admin/db-status
  const backupsStore = [];
  const backupRepo = {
    async create({ motor, destino }) {
      const rec = { id: `bk-${backupsStore.length + 1}`, motor, destino, estado: 'EN_CURSO' };
      backupsStore.push(rec);
      return rec;
    },
    async finish({ id, estado, error }) {
      const rec = backupsStore.find((b) => b.id === id);
      if (rec) Object.assign(rec, { estado, error });
      return rec;
    },
    async list() {
      return backupsStore;
    },
  };
  const backupService = createBackupService({
    backupRepo,
    verifyPg: async () => ({ ok: true, host: 'ep-demo.neon.tech', baseDatos: 'devbridge', version: 'PostgreSQL 16', usuario: 'devbridge_app', latenciaMs: 12 }),
    verifyNeo4j: async () => ({ ok: true, address: '127.0.0.1:7687', edicion: 'enterprise', version: '5.26.0', usuario: 'devbridge_app', latenciaMs: 8 }),
    execCmd: async () => {
      throw new Error('sin pg_dump en prueba unitaria');
    },
    createNeoDriver: () => {
      throw new Error('sin neo4j en prueba unitaria');
    },
  });
  const backupController = createBackupController({ backupService });

  const bkTrigger = makeRes();
  await backupController.triggerBackups({ user: { id: 'adm-1', role: 'ADMIN' } }, bkTrigger.res);
  assert.equal(bkTrigger.out.status, 202);
  assert.equal(bkTrigger.out.body.ids.length, 2);

  const statusCall = makeRes();
  await backupController.dbStatus({}, statusCall.res);
  assert.equal(statusCall.out.body.postgres.ok, true);
  assert.equal(statusCall.out.body.postgres.usuario, 'devbridge_app');
  assert.equal(statusCall.out.body.neo4j.ok, true);
  assert.equal(statusCall.out.body.neo4j.edicion, 'enterprise');

  // 3. Roles en el router: CLIENT no puede entrar a rutas de ADMIN ni DEVELOPER
  const router = createRouter({
    authController: {},
    publicController: {},
    userController: {},
    projectController: {},
    collabController: {},
    ticketController: {},
    analyticsController: {},
    financeController,
    backupController,
  });
  assert.ok(router.stack.some((l) => l.route?.path === '/finance/summary'));
  assert.ok(router.stack.some((l) => l.route?.path === '/me/wallet'));
  assert.ok(router.stack.some((l) => l.route?.path === '/admin/backups'));
  assert.ok(router.stack.some((l) => l.route?.path === '/admin/db-status'));

  // Verificación de authenticate + requireRole
  const clientToken = signAccessToken({ id: 'c1', role: 'CLIENT', name: 'Cliente' }, 's1');
  const req = { headers: { authorization: `Bearer ${clientToken}` } };
  let authErr;
  authenticate(req, {}, (e) => {
    authErr = e;
  });
  assert.equal(authErr, undefined);
  let adminErr;
  requireRole('ADMIN')(req, {}, (e) => {
    adminErr = e;
  });
  assert.equal(adminErr.status, 403);
  let devErr;
  requireRole('DEVELOPER')(req, {}, (e) => {
    devErr = e;
  });
  assert.equal(devErr.status, 403);
});

test('auditoría en PostgreSQL, parsePgDisplayInfo sin contraseñas y exportación Cypher por lotes', async () => {
  // 1. AuditRepository devuelve forma compatible con contrato y AdminAuditTab
  const auditRepo = createAuditRepository({
    async query() {
      return {
        rows: [
          {
            id: '42',
            actor: 'Angel Dzul',
            accion: 'RETIRO_APROBADO',
            objetivo: 'ret-1',
            detalle: '$8500.00 MXN',
            ip: '127.0.0.1',
            creado_en: new Date('2026-11-30T12:00:00.000Z'),
          },
        ],
      };
    },
  });
  const rows = await auditRepo.list('RETIRO_APROBADO');
  assert.equal(rows[0].id, '42');
  assert.equal(rows[0].action, 'RETIRO_APROBADO');
  assert.equal(rows[0].actor, 'Angel Dzul');
  assert.equal(rows[0].event.id, '42');

  // 2. parsePgDisplayInfo nunca expone contraseñas y resolveSslConfig detecta Neon/sslmode
  const info = parsePgDisplayInfo('postgresql://devbridge_app:SuperSecreto123@ep-cool.neon.tech:5432/devbridge?sslmode=require');
  assert.equal(info.host, 'ep-cool.neon.tech:5432');
  assert.equal(info.usuario, 'devbridge_app');
  assert.equal(info.baseDatos, 'devbridge');
  assert.equal(JSON.stringify(info).includes('SuperSecreto123'), false);
  assert.deepEqual(resolveSslConfig('postgresql://u:p@ep-cool.neon.tech/db?sslmode=require'), { rejectUnauthorized: true });

  // 3. Exportación Cypher genera sentencias UNWIND limpias
  const cypher = buildCypherExport({
    nodes: [
      { bid: 'n1', labels: ['User', 'Client'], props: { id: 'u1', name: 'Mariana' } },
      { bid: 'n2', labels: ['Project'], props: { id: 'p1', version: 1 } },
    ],
    rels: [{ start: 'n1', end: 'n2', type: 'REQUESTED', props: { at: '2026-11-30T00:00:00Z' } }],
  });
  assert.match(cypher, /UNWIND/);
  assert.match(cypher, /CREATE \(n:Client:User\)/);
  assert.match(cypher, /CREATE \(a\)-\[r:REQUESTED\]->\(b\)/);
  assert.match(cypher, /REMOVE n\._backupId/);
});

test('scripts SQL, Cypher y docker-compose.yml entregables existen y cumplen invariantes', () => {
  const pgSchema = fs.readFileSync(path.join(ROOT, 'database/postgres/01_esquema.sql'), 'utf8');
  const pgSec = fs.readFileSync(path.join(ROOT, 'database/postgres/02_seguridad.sql'), 'utf8');
  const pgData = fs.readFileSync(path.join(ROOT, 'database/postgres/03_datos.sql'), 'utf8');
  const neoSchema = fs.readFileSync(path.join(ROOT, 'database/neo4j/01_esquema.cypher'), 'utf8');
  const neoSec = fs.readFileSync(path.join(ROOT, 'database/neo4j/02_seguridad.cypher'), 'utf8');
  const compose = fs.readFileSync(path.join(ROOT, 'docker-compose.yml'), 'utf8');

  assert.match(pgSchema, /CREATE SCHEMA IF NOT EXISTS devbridge/);
  assert.match(pgSchema, /fn_liquidar_proyecto/);
  assert.match(pgSchema, /fn_resolver_retiro/);
  assert.match(pgSchema, /fn_reembolsar_pago/);
  assert.match(pgSchema, /FOR UPDATE/);
  assert.match(pgSchema, /ERRCODE = 'DB001'/);
  assert.match(pgSchema, /ERRCODE = 'DB002'/);
  assert.match(pgSchema, /ERRCODE = 'DB004'/);
  assert.match(pgSchema, /trg_auditoria_append_only/);
  assert.match(pgSchema, /trg_movimientos_append_only/);
  assert.match(pgSchema, /v_resumen_financiero/);
  assert.match(pgSchema, /v_ganancias_desarrollador/);

  assert.match(pgSec, /devbridge_owner/);
  assert.match(pgSec, /devbridge_app/);
  assert.match(pgSec, /devbridge_analista/);
  assert.match(pgSec, /devbridge_respaldo/);
  assert.match(pgSec, /REVOKE ALL ON SCHEMA public FROM PUBLIC/);
  assert.match(pgSec, /ENABLE ROW LEVEL SECURITY/);
  assert.match(pgSec, /GRANT EXECUTE ON FUNCTION devbridge\.fn_reembolsar_pago/);
  assert.match(pgSec, /:'pass_app'/);

  assert.match(pgData, /fn_liquidar_proyecto/);
  assert.match(neoSchema, /p\.version = 1/);
  assert.match(neoSec, /CREATE DATABASE devbridge IF NOT EXISTS/);
  assert.match(neoSec, /DENY READ \{passwordHash, tokenHash, prevHash\}/);
  assert.match(neoSec, /DENY MATCH \{\*\} ON GRAPH devbridge NODES Session, PasswordReset/);
  assert.match(compose, /neo4j:5-enterprise/);
  assert.match(compose, /NEO4J_ACCEPT_LICENSE_AGREEMENT:\s*"eval"/);
});

test('reembolso de pagos (POST /finance/payments/:id/refund): dualTx, 409 idempotente, Zod .strict(), auditoría y rol ADMIN', async () => {
  // 1. Validación Zod .strict()
  assert.equal(S.paymentRefundSchema.safeParse({ motivo: 'Acuerdo con cliente' }).success, true);
  assert.equal(S.paymentRefundSchema.safeParse({}).success, true);
  assert.equal(S.paymentRefundSchema.safeParse({ motivo: 'ok', estado: 'REEMBOLSADO' }).success, false);

  // 2. Flujo completo: crear + confirmar pago, luego reembolsar sincronizando PostgreSQL + Neo4j
  const store = createInMemoryFinanceStore();
  const created = await store.financeRepo.createPayment({
    proyectoId: 'proj-1',
    clienteId: 'cli-1',
    proveedor: 'demo',
    sessionId: 'demo_refund_1',
    monto: 10000,
  });
  await store.financeRepo.confirmPayment('demo_refund_1');

  const neoUnpaid = [];
  const projectRepo = {
    withNeo() {
      return this;
    },
    async markUnpaid(projectId) {
      neoUnpaid.push(projectId);
      return { projectId, title: 'Sistema Cafetería', clientId: 'cli-1', phase: 'ENTREGADO' };
    },
  };
  let dualTxCalled = 0;
  const dualTx = async (fn) => {
    dualTxCalled += 1;
    return fn({ pg: null, neo: null });
  };
  const notifications = [];
  const auditEvents = [];

  const financeService = createFinanceService({
    financeRepo: store.financeRepo,
    walletRepo: store.walletRepo,
    projectRepo,
    dualTx,
    notifier: {
      async notify(payload) {
        notifications.push(payload);
      },
    },
  });
  const financeController = createFinanceController({
    financeService,
    auditService: {
      async audit(_req, action, target, detail) {
        auditEvents.push({ action, target, detail });
      },
    },
  });

  // Verifica que la ruta esté registrada en el router
  const router = createRouter({
    authController: {},
    publicController: {},
    userController: {},
    projectController: {},
    collabController: {},
    ticketController: {},
    analyticsController: {},
    financeController,
    backupController: {},
  });
  assert.ok(router.stack.some((l) => l.route?.path === '/finance/payments/:id/refund'));

  // Reembolso válido -> 200 { pago }, actualiza PG y Neo4j, notifica y audita
  let resp = null;
  await financeController.refundPayment(
    {
      params: { id: created.id },
      body: { motivo: 'Devolución acordada' },
      user: { id: 'adm-1', name: 'Angel', role: 'ADMIN' },
    },
    { json: (payload) => { resp = payload; } },
  );
  assert.equal(resp.pago.estado, 'REEMBOLSADO');
  assert.equal(store.projectsFin.get('proj-1').estado_pago, 'REEMBOLSADO');
  assert.equal(dualTxCalled, 1);
  assert.deepEqual(neoUnpaid, ['proj-1']);
  assert.equal(notifications.some((n) => n.event === 'payment:refunded'), true);
  assert.equal(auditEvents.some((a) => a.action === 'PAGO_REEMBOLSADO' && a.target === created.id), true);

  // Segundo reembolso sobre el mismo pago -> 409 CONFLICT
  await assert.rejects(
    () => financeService.refundPayment(created.id, { id: 'adm-1', role: 'ADMIN' }, 'duplicado'),
    (e) => e.status === 409 && e.code === ERROR_CODES.CONFLICT,
  );

  // Pago inexistente -> 404 NOT_FOUND
  await assert.rejects(
    () => financeService.refundPayment('pay-inexistente', { id: 'adm-1', role: 'ADMIN' }),
    (e) => e.status === 404 && e.code === ERROR_CODES.NOT_FOUND,
  );
});

test('ticketService adjunta ref opaco por proyecto y getDbStatus oculta credenciales en errores', async () => {
  const ticketService = createTicketService({
    ticketRepo: {
      async list() {
        return [{ ticket: { id: 't1', title: 'Bug' }, project: { id: 'proj-99', title: 'App' } }];
      },
    },
  });
  const list = await ticketService.listTickets({ id: 'adm-1', role: 'ADMIN' });
  assert.equal(typeof list[0].project.ref, 'string');
  assert.notEqual(list[0].project.ref, 'proj-99');

  const backupService = createBackupService({
    backupRepo: { list: async () => [] },
    verifyPg: async () => ({ ok: false, error: 'Fallo conectando a postgresql://admin:ClaveSecreta99@ep-1.neon.tech/db' }),
    verifyNeo4j: async () => ({ ok: false, error: 'Fallo bolt://neo4j:OtraClave88@10.0.0.5:7687' }),
  });
  const status = await backupService.getDbStatus();
  assert.equal(status.postgres.error.includes('ClaveSecreta99'), false);
  assert.equal(status.neo4j.error.includes('OtraClave88'), false);
  assert.match(status.postgres.error, /\/\/\*\*\*@/);
  assert.match(status.neo4j.error, /\/\/\*\*\*@/);
});
