// Carga y valida las variables de entorno. Las credenciales NUNCA van en el código.
import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const required = ['NEO4J_URI', 'NEO4J_USER', 'NEO4J_PASSWORD', 'JWT_SECRET'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Faltan variables de entorno: ${missing.join(', ')}. Copia backend/.env.example a backend/.env`);
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET debe tener al menos 32 caracteres aleatorios.');
  process.exit(1);
}

const isProd = process.env.NODE_ENV === 'production';
const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

// Si URL_TOKEN_SECRET no existe en .env, se deriva determinísticamente con HMAC-SHA256(JWT_SECRET, "url-token")
const urlTokenSecret =
  process.env.URL_TOKEN_SECRET && process.env.URL_TOKEN_SECRET.trim().length > 0
    ? process.env.URL_TOKEN_SECRET.trim()
    : crypto.createHmac('sha256', process.env.JWT_SECRET).update('url-token').digest('hex');

const rawRetention = Number.parseInt(process.env.BACKUP_RETENTION || '7', 10);
const backupRetention = Number.isFinite(rawRetention) && rawRetention >= 1 ? rawRetention : 7;

const backupDir = process.env.BACKUP_DIR && process.env.BACKUP_DIR.trim().length > 0
  ? path.resolve(process.env.BACKUP_DIR.trim())
  : path.join(ROOT_DIR, 'backups');

export const env = {
  isProd,
  // --- PostgreSQL (Neon / local) ---
  pgUrl: process.env.PG_URL || '',
  pgAdminUrl: process.env.PG_ADMIN_URL || '',
  pgBackupUrl: process.env.PG_BACKUP_URL || '',
  pgReplicaUrl: process.env.PG_REPLICA_URL || '',
  pgStatementTimeoutMs: Number(process.env.PG_STATEMENT_TIMEOUT_MS || 15_000),

  // --- Neo4j 5 Enterprise (Docker / túnel) ---
  neo4jUri: process.env.NEO4J_URI,
  neo4jUser: process.env.NEO4J_USER,
  neo4jPassword: process.env.NEO4J_PASSWORD,
  neo4jDatabase: process.env.NEO4J_DATABASE || 'devbridge',
  neo4jAdminUser: process.env.NEO4J_ADMIN_USER || 'neo4j',
  neo4jAdminPassword: process.env.NEO4J_ADMIN_PASSWORD || '',
  neo4jBackupUser: process.env.NEO4J_BACKUP_USER || '',
  neo4jBackupPassword: process.env.NEO4J_BACKUP_PASSWORD || '',

  // --- Réplica remota de grafo (Neo4j AuraDB, opcional) ---
  auraUri: process.env.AURA_URI || '',
  auraUser: process.env.AURA_USER || '',
  auraPassword: process.env.AURA_PASSWORD || '',
  auraDatabase: process.env.AURA_DATABASE || 'neo4j',

  // --- Respaldos (la app arranca aunque falten estas variables) ---
  backupDir,
  backupCron: (process.env.BACKUP_CRON || '').trim(),
  backupRetention,

  // --- Seguridad y servidor ---
  jwtSecret: process.env.JWT_SECRET,
  urlTokenSecret,
  port: Number(process.env.PORT || 4000),
  // URL pública de la app (para enlaces en correos y redirecciones de Stripe)
  appUrl: (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  // Número de proxies delante (Render, Railway, Nginx): necesario para IP real y cookies seguras
  trustProxy: Number(process.env.TRUST_PROXY || (isProd ? 1 : 0)),
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'DevBridge <no-reply@devbridge.mx>',
  },
};

export const paymentsEnabled = Boolean(env.stripeSecretKey && env.stripeWebhookSecret);
