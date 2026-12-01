// Errores HTTP, códigos estándar del contrato de la API y mapeo de SQLSTATE de PostgreSQL

export const ERROR_CODES = Object.freeze({
  NOT_FOUND: 'NOT_FOUND',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  VALIDATION: 'VALIDATION',
  CONFLICT: 'CONFLICT',
  RATE_LIMIT: 'RATE_LIMIT',
  SERVER: 'SERVER',
  DB_UNAVAILABLE: 'DB_UNAVAILABLE',
  LINK_INVALID: 'LINK_INVALID',
  LINK_EXPIRED: 'LINK_EXPIRED',
  PENDING_APPROVAL: 'PENDING_APPROVAL',
  FILE_INVALID: 'FILE_INVALID',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  SALDO_INSUFICIENTE: 'SALDO_INSUFICIENTE',
  RETIRO_YA_RESUELTO: 'RETIRO_YA_RESUELTO',
  CONFLICTO_VERSION: 'CONFLICTO_VERSION',
});

export function defaultCodeForStatus(status) {
  switch (status) {
    case 400:
    case 422:
      return ERROR_CODES.VALIDATION;
    case 401:
      return ERROR_CODES.UNAUTHORIZED;
    case 403:
      return ERROR_CODES.FORBIDDEN;
    case 404:
      return ERROR_CODES.NOT_FOUND;
    case 409:
      return ERROR_CODES.CONFLICT;
    case 410:
      return ERROR_CODES.LINK_EXPIRED;
    case 413:
      return ERROR_CODES.FILE_TOO_LARGE;
    case 423:
    case 429:
      return ERROR_CODES.RATE_LIMIT;
    case 503:
      return ERROR_CODES.DB_UNAVAILABLE;
    default:
      return ERROR_CODES.SERVER;
  }
}

export class HttpError extends Error {
  constructor(status, message, details = undefined, code = undefined) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    if (typeof details === 'string' && !code && details in ERROR_CODES) {
      this.code = details;
      this.details = undefined;
    } else if (details && typeof details === 'object' && !Array.isArray(details) && 'code' in details && !code) {
      this.code = details.code;
      this.details = details.details;
    } else {
      this.details = details;
      this.code = code && code in ERROR_CODES ? code : defaultCodeForStatus(status);
    }
  }
}

class ValidationError extends HttpError {
  constructor(message = 'Datos inválidos', details = undefined) {
    super(400, message, details, ERROR_CODES.VALIDATION);
  }
}

class UnauthorizedError extends HttpError {
  constructor(message = 'Inicia sesión para continuar') {
    super(401, message, undefined, ERROR_CODES.UNAUTHORIZED);
  }
}

class ForbiddenError extends HttpError {
  constructor(message = 'No tienes permiso para realizar esta acción') {
    super(403, message, undefined, ERROR_CODES.FORBIDDEN);
  }
}

class PendingApprovalError extends HttpError {
  constructor(message = 'Tu cuenta de programador está en revisión por un administrador') {
    super(403, message, undefined, ERROR_CODES.PENDING_APPROVAL);
  }
}

class NotFoundError extends HttpError {
  constructor(what = 'Recurso') {
    super(404, `${what} no encontrado`, undefined, ERROR_CODES.NOT_FOUND);
  }
}

class LinkInvalidError extends HttpError {
  constructor(message = 'Este enlace de proyecto no es válido o no te pertenece') {
    super(404, message, undefined, ERROR_CODES.LINK_INVALID);
  }
}

class ConflictError extends HttpError {
  constructor(message = 'El recurso ya existe o entró en conflicto', code = ERROR_CODES.CONFLICT) {
    super(409, message, undefined, code);
  }
}

class LinkExpiredError extends HttpError {
  constructor(message = 'Este enlace venció. Ábrelo de nuevo desde tu panel') {
    super(410, message, undefined, ERROR_CODES.LINK_EXPIRED);
  }
}

class FileInvalidError extends HttpError {
  constructor(message = 'El archivo enviado no es un PDF válido') {
    super(400, message, undefined, ERROR_CODES.FILE_INVALID);
  }
}

class FileTooLargeError extends HttpError {
  constructor(message = 'El archivo supera el límite máximo permitido de 5 MB') {
    super(413, message, undefined, ERROR_CODES.FILE_TOO_LARGE);
  }
}

class RateLimitError extends HttpError {
  constructor(message = 'Demasiadas solicitudes. Espera un momento e intenta de nuevo', status = 429) {
    super(status, message, undefined, ERROR_CODES.RATE_LIMIT);
  }
}

class DbUnavailableError extends HttpError {
  constructor(message = 'La base de datos no está disponible en este momento. Intenta de nuevo.') {
    super(503, message, undefined, ERROR_CODES.DB_UNAVAILABLE);
  }
}

// Constructores funcionales usados en servicios, políticas y controladores
export const notFound = (what = 'Recurso') => new NotFoundError(what);
export const unauthorized = (msg = 'Inicia sesión para continuar') => new UnauthorizedError(msg);
export const forbidden = (msg = 'No tienes permiso para esta acción') => new ForbiddenError(msg);
export const badRequest = (msg = 'Datos inválidos', details = undefined) => new ValidationError(msg, details);
export const conflict = (msg = 'El recurso ya existe o está en conflicto', code = ERROR_CODES.CONFLICT) =>
  new ConflictError(msg, code);
export const insufficientBalance = (msg = 'No cuentas con saldo suficiente para este retiro') =>
  new ConflictError(msg, ERROR_CODES.SALDO_INSUFICIENTE);
export const withdrawalAlreadyResolved = (msg = 'Este retiro ya fue resuelto anteriormente') =>
  new ConflictError(msg, ERROR_CODES.RETIRO_YA_RESUELTO);
export const versionConflict = (msg = 'El proyecto fue modificado por otra operación. Recarga e intenta de nuevo.') =>
  new ConflictError(msg, ERROR_CODES.CONFLICTO_VERSION);
export const rateLimited = (msg = 'Demasiadas solicitudes. Intenta más tarde.', status = 429) =>
  new RateLimitError(msg, status);
export const linkInvalid = (msg = 'Este enlace de proyecto no es válido o no te pertenece') =>
  new LinkInvalidError(msg);
export const linkExpired = (msg = 'Este enlace venció. Ábrelo de nuevo desde tu panel') =>
  new LinkExpiredError(msg);
export const pendingApproval = (msg = 'Tu cuenta de programador está pendiente de aprobación por un administrador') =>
  new PendingApprovalError(msg);
export const fileInvalid = (msg = 'El archivo enviado no es un PDF válido') =>
  new FileInvalidError(msg);
export const fileTooLarge = (msg = 'El archivo supera el límite máximo permitido de 5 MB') =>
  new FileTooLargeError(msg);
export const dbUnavailable = (msg = 'La base de datos en la nube no está disponible. Intenta de nuevo.') =>
  new DbUnavailableError(msg);

/**
 * Traduce códigos SQLSTATE de PostgreSQL (incluyendo excepciones propias de funciones PL/pgSQL)
 * a errores HTTP del contrato de la API. Devuelve null si el error no corresponde a PostgreSQL.
 */
export function mapPgError(err) {
  const code = err?.code;
  if (typeof code !== 'string') return null;

  switch (code) {
    case 'DB001':
      return insufficientBalance('Saldo insuficiente en la billetera del desarrollador');
    case 'DB002':
      return withdrawalAlreadyResolved('Este retiro ya fue resuelto anteriormente');
    case 'DB003':
      return conflict('El proyecto aún no tiene un desarrollador asignado para liquidar');
    case 'DB004':
      return conflict('Solo se pueden reembolsar pagos confirmados (estado PAGADO)');
    case 'DB404':
      return notFound('Registro financiero');
    case '22P02': // invalid_text_representation (ej. UUID malformado)
      return badRequest('El identificador o formato de dato enviado no es válido');
    case '22003': // numeric_value_out_of_range
      return badRequest('El valor numérico excede el rango permitido');
    case '23505': // unique_violation
      return conflict('Ya existe un registro con ese valor único');
    case '23514': // check_violation
      if (/saldo/i.test(`${err.constraint || ''} ${err.message || ''}`)) {
        return insufficientBalance('El saldo de la billetera no puede ser negativo');
      }
      return badRequest('Los datos no cumplen las restricciones de integridad financiera');
    case '23503': // foreign_key_violation
      return badRequest('Referencia a un registro financiero inexistente');
    case '55000': // object_not_in_prerequisite_state (triggers append-only)
      return forbidden('No se permite modificar ni eliminar registros inmutables');
    case '40001': // serialization_failure
    case '40P01': // deadlock_detected
      return conflict('Conflicto de concurrencia en la base de datos. Intenta de nuevo.');
    case '57014': // query_canceled / statement_timeout
    case '55P03': // lock_not_available
    case '08001':
    case '08006':
    case '57P01':
    case 'ECONNREFUSED':
      return dbUnavailable('PostgreSQL no está disponible o tardó demasiado en responder.');
    default:
      return null;
  }
}

export function formatZodIssues(issues = []) {
  return issues.map((i) => {
    const path = Array.isArray(i.path) && i.path.length > 0 ? i.path.join('.') : 'entrada';
    return {
      campo: path,
      mensaje: i.message,
      field: path,
      message: i.message,
    };
  });
}

/** Valida req.body, req.query o req.params con un esquema zod y devuelve los datos limpios. */
export function validate(schema, data) {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw badRequest('Datos inválidos', formatZodIssues(parsed.error.issues));
  }
  return parsed.data;
}

/** Envuelve controladores async para mandar los errores al middleware central. */
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
