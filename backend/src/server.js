// Punto de entrada del backend: API REST, SSE, programador de respaldos y frontend compilado
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { driver, verifyNeo4j } from './config/neo4j.js';
import { closePg, verifyPg } from './config/postgres.js';
import { container } from './container.js';
import { createRouter } from './routes/index.js';
import { rejectParameterPollution } from './middlewares/auth.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { ERROR_CODES, asyncHandler } from './utils/errors.js';

const { adapters, services, controllers } = container;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', env.trustProxy);

// Encabezados de seguridad con Helmet (CSP estricta, nosniff, Referrer-Policy, COOP, CORP)
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'https://fonts.gstatic.com'],
        'img-src': ["'self'", 'data:'],
        'connect-src': ["'self'"],
        'object-src': ["'none'"],
        'base-uri': ["'self'"],
        'frame-ancestors': ["'none'"],
        'form-action': ["'self'", 'https://checkout.stripe.com'],
        // Solo en producción (HTTPS): forzar que todo recurso se pida por HTTPS
        'upgrade-insecure-requests': env.isProd ? [] : null,
      },
    },
    xContentTypeOptions: true, // X-Content-Type-Options: nosniff
    referrerPolicy: { policy: 'no-referrer' },
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    crossOriginEmbedderPolicy: false,
    strictTransportSecurity: env.isProd ? { maxAge: 31536000, includeSubDomains: true } : false,
  }),
);

// Permissions-Policy restrictivo para bloquear APIs sensibles del navegador no utilizadas
app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(self)');
  next();
});

// CORS restringido exclusivamente al origen configurado
app.use(
  cors({
    origin: env.corsOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-DevBridge-Client', 'X-File-Name'],
  }),
);

// El webhook de Stripe necesita el cuerpo sin procesar para verificar la firma
app.post(
  '/api/webhooks/stripe',
  express.raw({ type: 'application/json', limit: '1mb' }),
  asyncHandler(controllers.collabController.stripeWebhook),
);

app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());
app.use(rejectParameterPollution);

app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60_000,
    limit: 900,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: (req) => req.path === '/events',
    message: {
      error: 'Demasiadas solicitudes. Intenta más tarde.',
      code: ERROR_CODES.RATE_LIMIT,
    },
  }),
);

app.get('/api/health', async (_req, res) => {
  const [postgres, neo4j] = await Promise.all([verifyPg(), verifyNeo4j()]);
  const ok = Boolean(postgres.ok && neo4j.ok);
  res.status(ok ? 200 : 503).json({
    ok,
    databases: {
      neo4j: { ok: neo4j.ok },
      postgres: { ok: postgres.ok },
    },
    liveConnections: adapters.realtime.connectedCount(),
  });
});

app.use('/api', createRouter(controllers, { subscribe: adapters.realtime.subscribe }));
app.use('/api', (_req, res) =>
  res.status(404).json({
    error: 'Ruta no encontrada',
    code: ERROR_CODES.NOT_FOUND,
  }),
);

// Sirve el frontend compilado (npm run build) para desplegar todo como una sola app
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '7d', index: false }));
  app.get(/^(?!\/api).*/, (_req, res) =>
    res.set('Cache-Control', 'no-cache').sendFile(path.join(dist, 'index.html')),
  );
}

app.use(errorHandler);

const backupCronTask = services.backupService.startScheduler();

const server = app.listen(env.port, async () => {
  console.log(`API escuchando en http://localhost:${env.port} (${env.isProd ? 'producción' : 'desarrollo'})`);
  const [neo, pgStatus] = await Promise.all([verifyNeo4j(), verifyPg()]);
  if (neo.ok) {
    console.log(`Conectado a Neo4j ${neo.version} (${neo.edicion}) en ${neo.address} como ${neo.usuario}`);
  } else {
    console.error('No se pudo conectar a Neo4j:', neo.error);
  }
  if (pgStatus.ok) {
    console.log(`Conectado a PostgreSQL (${pgStatus.baseDatos}) en ${pgStatus.host} como ${pgStatus.usuario}`);
  } else {
    console.error('No se pudo conectar a PostgreSQL:', pgStatus.error);
  }
});

// Mantenimiento: limpia sesiones vencidas, enlaces de recuperación y notificaciones viejas cada hora
const maintenance = setInterval(() => {
  Promise.all([services.authService.cleanup(), services.notifier.trim()]).catch((e) =>
    console.error('Mantenimiento:', e.message),
  );
}, 60 * 60_000);
maintenance.unref();

async function shutdown() {
  console.log('Cerrando servidor...');
  backupCronTask?.stop?.();
  server.close();
  await Promise.allSettled([driver.close(), closePg()]);
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
