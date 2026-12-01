// Esquemas de validación de entrada (zod). Se valida TODO lo que llega del cliente (body, params y query).
// Todos los objetos usan .strict() para impedir asignación masiva (Mass Assignment).
import path from 'node:path';
import { z } from 'zod';

const safeIdSchema = z
  .string()
  .trim()
  .min(1, 'Identificador requerido')
  .max(64, 'Identificador demasiado largo')
  .regex(/^[A-Za-z0-9_-]+$/, 'Identificador con formato no permitido');

export const idParamSchema = z.object({ id: safeIdSchema }).strict();

export const skillNameParamSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/^[^/\\<>\0]+$/, 'Nombre de habilidad inválido'),
  })
  .strict();

const skillRef = z
  .object({
    name: z.string().trim().min(1).max(40),
    minLevel: z.number().int().min(1).max(5).optional(),
  })
  .strict();

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD');

// Contraseña: 8+ caracteres, con letras y números (y máximo 72 por el límite de bcrypt)
// Contraseñas más usadas en filtraciones públicas: se rechazan aunque cumplan el formato
const COMMON = new Set([
  'password1', 'password123', 'qwerty123', 'abc12345', 'abcd1234', '12345678a', 'a12345678',
  'iloveyou1', 'contraseña1', 'contrasena1', 'admin123', 'admin1234', 'welcome1', 'mexico123', 'passw0rd',
  'qwerty12', '1q2w3e4r', 'asdf1234', 'zaq12wsx', 'letmein1', 'monkey123', 'dragon123', 'futbol123', 'america1',
]);

export const password = z
  .string()
  .min(8, 'Mínimo 8 caracteres')
  .max(72)
  .regex(/[A-Za-z]/, 'Debe incluir al menos una letra')
  .regex(/\d/, 'Debe incluir al menos un número')
  .refine((p) => !COMMON.has(p.toLowerCase()), 'Esa contraseña es demasiado común; elige otra');

export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.email().max(120),
    password,
    role: z.enum(['CLIENT', 'DEVELOPER']),
    company: z.string().trim().max(80).optional(),
    bio: z.string().trim().max(500).optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.email().max(120),
    password: z.string().min(1).max(72),
  })
  .strict();

export const switchRoleSchema = z
  .object({
    role: z.enum(['CLIENT', 'DEVELOPER', 'ADMIN']),
  })
  .strict();

export const forgotSchema = z
  .object({
    email: z.email().max(120),
  })
  .strict();

export const resetSchema = z
  .object({
    token: z.string().trim().min(20).max(128).regex(/^[A-Za-z0-9_-]+$/),
    password,
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(72),
    newPassword: password,
  })
  .strict();

export const messageSchema = z
  .object({
    text: z.string().trim().min(1).max(2000),
  })
  .strict();

export const ratingSchema = z
  .object({
    score: z.number().int().min(1).max(5),
    comment: z.string().trim().max(500).optional(),
  })
  .strict();

export const userUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    company: z.string().trim().max(80).optional(),
    bio: z.string().trim().max(500).optional(),
    available: z.boolean().optional(),
  })
  .strict();

export const skillsSchema = z
  .object({
    skills: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(40),
            level: z.number().int().min(1).max(5),
          })
          .strict(),
      )
      .max(30),
  })
  .strict();

export const skillSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    category: z.string().trim().min(1).max(40),
    related: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  })
  .strict();

export const projectSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(10).max(3000),
    category: z.string().trim().min(2).max(40),
    budget: z.number().positive().max(10_000_000),
    deadline: dateStr,
    skills: z.array(skillRef).max(15).default([]),
  })
  .strict();

export const projectUpdateSchema = projectSchema
  .partial()
  .extend({
    version: z.number().int().positive().optional(),
  })
  .strict();

export const approveSchema = z
  .object({
    commissionRate: z.number().min(0.05).max(0.5),
    specs: z.string().trim().max(3000).optional(),
    version: z.number().int().positive().optional(),
  })
  .strict();

export const rejectSchema = z
  .object({
    reason: z.string().trim().max(300).optional(),
    version: z.number().int().positive().optional(),
  })
  .strict();

export const assignSchema = z
  .object({
    devId: safeIdSchema,
  })
  .strict();

// Solo http(s): evita enlaces javascript: o data: que ejecutarían código al hacer clic (XSS)
const httpUrl = z.url({ protocol: /^https?$/, hostname: z.regexes.domain }).max(500);

export const deliverableSchema = z
  .object({
    url: httpUrl,
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export const reviewSchema = z
  .object({
    approved: z.boolean(),
    feedback: z.string().trim().max(1000).optional(),
    version: z.number().int().positive().optional(),
  })
  .strict();

export const ticketSchema = z
  .object({
    projectId: safeIdSchema,
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(5).max(2000),
    severity: z.enum(['BAJA', 'MEDIA', 'ALTA']),
  })
  .strict();

export const ticketUpdateSchema = z
  .object({
    title: z.string().trim().min(3).max(120).optional(),
    description: z.string().trim().min(5).max(2000).optional(),
    severity: z.enum(['BAJA', 'MEDIA', 'ALTA']).optional(),
    status: z.enum(['ABIERTO', 'EN_PROCESO', 'RESUELTO']).optional(),
  })
  .strict();

export const estimateSchema = z
  .object({
    type: z.enum(['web', 'movil', 'ecommerce', 'sistema', 'automatizacion']),
    features: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
    urgency: z.enum(['normal', 'urgente']).default('normal'),
  })
  .strict();

// Esquemas para query params y cuerpos auxiliares
export const listUsersQuerySchema = z
  .object({
    role: z.enum(['CLIENT', 'DEVELOPER', 'ADMIN']).optional(),
  })
  .strict();

export const listProjectsQuerySchema = z
  .object({
    phase: z.enum(['SOLICITUD', 'PUBLICADO', 'DESARROLLO', 'QA', 'ENTREGADO', 'CANCELADO']).optional(),
  })
  .strict();

export const listTicketsQuerySchema = z
  .object({
    projectId: safeIdSchema.optional(),
  })
  .strict();

export const auditQuerySchema = z
  .object({
    action: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .regex(/^[A-Za-z0-9_:-]+$/, 'Filtro de acción inválido')
      .optional(),
  })
  .strict();

export const neighborhoodQuerySchema = z
  .object({
    depth: z.coerce.number().int().min(1).max(3).default(2),
  })
  .strict();

export const connectionPathQuerySchema = z
  .object({
    from: safeIdSchema,
    to: safeIdSchema,
  })
  .strict();

export const readNotificationsSchema = z
  .object({
    id: safeIdSchema.nullable().optional(),
  })
  .strict();

// Finanzas, billeteras y retiros (PostgreSQL)
export const paymentsQuerySchema = z
  .object({
    estado: z.enum(['PENDIENTE', 'PAGADO', 'REEMBOLSADO']).optional(),
  })
  .strict();

export const withdrawalsQuerySchema = z
  .object({
    estado: z.enum(['SOLICITADO', 'APROBADO', 'RECHAZADO']).optional(),
  })
  .strict();

export const withdrawalRequestSchema = z
  .object({
    monto: z.number().finite().positive('El monto debe ser mayor a 0').max(10_000_000),
  })
  .strict();

export const withdrawalResolveSchema = z
  .object({
    nota: z.string().trim().max(500).optional(),
  })
  .strict();

export const paymentRefundSchema = z
  .object({
    motivo: z.string().trim().max(500).optional(),
  })
  .strict();

// Sanea el nombre de un PDF (máx 100 caracteres) y quita rutas o caracteres raros
export function sanitizeFileName(rawName) {
  if (!rawName || typeof rawName !== 'string') return 'cv.pdf';
  let decoded = rawName;
  try {
    decoded = decodeURIComponent(rawName);
  } catch {
    decoded = rawName;
  }
  const base = path.basename(decoded.replace(/\\/g, '/'));
  const cleaned = base
    .replace(/[\x00-\x1f\x7f"';<>|`$]/g, '')
    .replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ._ -]/g, '_')
    .replace(/\.\.+/g, '.')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[._\s-]+|[._\s-]+$/g, '');

  if (!cleaned) return 'cv.pdf';
  const withoutExt = cleaned.toLowerCase().endsWith('.pdf') ? cleaned.slice(0, -4).trim() : cleaned;
  const stem = (withoutExt || 'cv').slice(0, 96);
  return `${stem}.pdf`;
}
