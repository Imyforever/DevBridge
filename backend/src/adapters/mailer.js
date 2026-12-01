// Envío de correos por SMTP o en consola para desarrollo
import nodemailer from 'nodemailer';

function createSmtpMailer({
  host,
  port = 587,
  user = '',
  pass = '',
  from = 'DevBridge <no-reply@devbridge.mx>',
  transport = null,
} = {}) {
  const client =
    transport ??
    nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user ? { user, pass } : undefined,
    });

  return {
    mode: 'smtp',
    enabled: true,
    async sendMail({ to, subject, text }) {
      await client.sendMail({ from, to, subject, text });
    },
  };
}

function createConsoleMailer({ isProd = false, logger = console } = {}) {
  return {
    mode: 'console',
    enabled: false,
    async sendMail({ to, subject, text }) {
      if (!isProd) {
        logger.log(`\n[correo de desarrollo] Para: ${to}\nAsunto: ${subject}\n${text}\n`);
      }
    },
  };
}

export function createMailer(config = {}) {
  if (config.smtp?.host) {
    return createSmtpMailer(config.smtp);
  }
  return createConsoleMailer({ isProd: Boolean(config.isProd) });
}
