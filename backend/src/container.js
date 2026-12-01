// Conecta repositorios, adaptadores, servicios y controladores en un solo lugar
import { env, paymentsEnabled as defaultPaymentsEnabled } from './config/env.js';
import { read, write, writeTx, verifyNeo4j } from './config/neo4j.js';
import { query as pgQuery, tx as pgTx, verifyPg, pool as pgPool } from './config/postgres.js';
import { createDualTx } from './config/dualTx.js';
import { signAccessToken } from './middlewares/auth.js';
import { randomToken, sha256 } from './utils/crypto.js';
import { createUrlTokenService } from './security/urlTokens.js';

import { createUserRepository } from './repositories/userRepository.js';
import { createSessionRepository } from './repositories/sessionRepository.js';
import { createProjectRepository } from './repositories/projectRepository.js';
import { createTicketRepository } from './repositories/ticketRepository.js';
import { createCollabRepository } from './repositories/collabRepository.js';
import { createNotificationRepository } from './repositories/notificationRepository.js';
import { createAnalyticsRepository } from './repositories/analyticsRepository.js';
import { createAuditRepository } from './repositories/auditRepository.js';
import { createFinanceRepository } from './repositories/financeRepository.js';
import { createWalletRepository } from './repositories/walletRepository.js';
import { createBackupRepository } from './repositories/backupRepository.js';

import { createStripeGateway } from './adapters/payments/stripeGateway.js';
import { createDemoGateway } from './adapters/payments/demoGateway.js';
import { createMailer } from './adapters/mailer.js';
import { createRealtimeAdapter } from './adapters/realtime.js';
import { createLocalFileStorage } from './adapters/storage/localFileStorage.js';

import { createNotifier } from './services/notifier.js';
import { createAuthService } from './services/authService.js';
import { createUserService } from './services/userService.js';
import { createProjectService } from './services/projectService.js';
import { createTicketService } from './services/ticketService.js';
import { createCollabService } from './services/collabService.js';
import { createAnalyticsService } from './services/analyticsService.js';
import { createAuditService } from './services/auditService.js';
import { createFinanceService } from './services/financeService.js';
import { createBackupService } from './services/backupService.js';

import { createAuthController } from './controllers/authController.js';
import { createUserController } from './controllers/userController.js';
import { createProjectController } from './controllers/projectController.js';
import { createTicketController } from './controllers/ticketController.js';
import { createCollabController } from './controllers/collabController.js';
import { createAnalyticsController } from './controllers/analyticsController.js';
import { createPublicController } from './controllers/publicController.js';
import { createFinanceController } from './controllers/financeController.js';
import { createBackupController } from './controllers/backupController.js';

// Arma las dependencias del backend (acepta overrides para pruebas en memoria)
export function createContainer(overrides = {}) {
  const config = overrides.env ?? env;
  const db = overrides.db ?? { read, write, writeTx };
  const pg = overrides.pg ?? { query: pgQuery, tx: pgTx, verifyPg, pool: pgPool };
  const useStripe = overrides.paymentsEnabled ?? defaultPaymentsEnabled;

  // 1. Repositorios (Neo4j para grafo; PostgreSQL para finanzas, billeteras, auditoría y respaldos)
  const userRepo = overrides.userRepo ?? createUserRepository(db);
  const sessionRepo = overrides.sessionRepo ?? createSessionRepository(db);
  const projectRepo = overrides.projectRepo ?? createProjectRepository(db);
  const ticketRepo = overrides.ticketRepo ?? createTicketRepository(db);
  const collabRepo = overrides.collabRepo ?? createCollabRepository(db);
  const notificationRepo = overrides.notificationRepo ?? createNotificationRepository(db);
  const analyticsRepo = overrides.analyticsRepo ?? createAnalyticsRepository(db);
  const auditRepo = overrides.auditRepo ?? createAuditRepository(pg);
  const financeRepo = overrides.financeRepo ?? createFinanceRepository(pg);
  const walletRepo = overrides.walletRepo ?? createWalletRepository(pg);
  const backupRepo = overrides.backupRepo ?? createBackupRepository(pg);

  const dualTx =
    overrides.dualTx ??
    createDualTx({
      pgPool: pg.pool,
      neoWriteTx: db.writeTx,
      auditLog: (entry) => auditRepo.log(entry),
    });

  // 2. Adaptadores externos
  const paymentGateway =
    overrides.paymentGateway ??
    (useStripe
      ? createStripeGateway({
          secretKey: config.stripeSecretKey,
          webhookSecret: config.stripeWebhookSecret,
          appUrl: config.appUrl,
        })
      : createDemoGateway());
  const mailer = overrides.mailer ?? createMailer(config);
  const realtime = overrides.realtime ?? createRealtimeAdapter();
  const fileStorage = overrides.fileStorage ?? createLocalFileStorage({ baseDir: config.cvStorageDir });
  const urlTokens =
    overrides.urlTokens ??
    createUrlTokenService({
      secret: config.urlTokenSecret,
      jwtSecret: config.jwtSecret,
    });

  // 3. Servicios
  const notifier = overrides.notifier ?? createNotifier({ notificationRepo, realtime, urlTokens });
  const authService = createAuthService({
    userRepo,
    sessionRepo,
    financeRepo,
    mailer,
    tokens: overrides.tokens ?? { signAccessToken, randomToken, sha256 },
    clock: overrides.clock ?? { now: () => new Date() },
    appUrl: config.appUrl,
  });
  const userService = createUserService({ userRepo, financeRepo, fileStorage, notifier });
  const projectService = createProjectService({
    projectRepo,
    collabRepo,
    userRepo,
    financeRepo,
    dualTx,
    notifier,
    realtime,
    urlTokens,
  });
  const ticketService = createTicketService({ ticketRepo, projectRepo, notifier, urlTokens });
  const collabService = createCollabService({
    collabRepo,
    paymentGateway,
    financeRepo,
    projectRepo,
    dualTx,
    notifier,
    urlTokens,
  });
  const analyticsService = createAnalyticsService({ analyticsRepo, userRepo, urlTokens });
  const auditService = createAuditService({ auditRepo });
  const financeService = createFinanceService({
    financeRepo,
    walletRepo,
    userRepo,
    projectRepo,
    dualTx,
    notifier,
  });
  const backupService = createBackupService({
    backupRepo,
    config,
    verifyPg: overrides.verifyPg ?? pg.verifyPg ?? verifyPg,
    verifyNeo4j: overrides.verifyNeo4j ?? verifyNeo4j,
  });

  // 4. Controladores
  const authController = createAuthController({ authService, userService, auditService, realtime });
  const userController = createUserController({ userService, collabService, notifier, auditService });
  const projectController = createProjectController({ projectService, auditService });
  const ticketController = createTicketController({ ticketService });
  const collabController = createCollabController({ collabService });
  const analyticsController = createAnalyticsController({ analyticsService, auditService });
  const publicController = createPublicController({ analyticsService, userService, paymentGateway });
  const financeController = createFinanceController({ financeService, auditService });
  const backupController = createBackupController({ backupService, auditService });

  const repositories = {
    userRepo,
    sessionRepo,
    projectRepo,
    ticketRepo,
    collabRepo,
    notificationRepo,
    analyticsRepo,
    auditRepo,
    financeRepo,
    walletRepo,
    backupRepo,
  };

  const adapters = {
    paymentGateway,
    mailer,
    realtime,
    fileStorage,
    urlTokens,
  };

  const services = {
    notifier,
    authService,
    userService,
    projectService,
    ticketService,
    collabService,
    analyticsService,
    auditService,
    financeService,
    backupService,
  };

  const controllers = {
    authController,
    userController,
    projectController,
    ticketController,
    collabController,
    analyticsController,
    publicController,
    financeController,
    backupController,
  };

  return {
    repositories,
    adapters,
    services,
    controllers,
  };
}

export const container = createContainer();
