// Manejo centralizado de errores HTTP con formato { error, code, details? }
import neo4j from 'neo4j-driver';
import { ERROR_CODES, HttpError, defaultCodeForStatus, formatZodIssues, mapPgError } from '../utils/errors.js';

export function errorHandler(err, _req, res, _next) {
  if (!err) {
    return res.status(500).json({
      error: 'Error interno del servidor',
      code: ERROR_CODES.SERVER,
    });
  }

  // 1. Violación de restricción de unicidad en Neo4j (p. ej. correo o habilidad duplicada)
  if (err.code === 'Neo.ClientError.Schema.ConstraintValidationFailed') {
    return res.status(409).json({
      error: 'Ya existe un registro con ese valor único',
      code: ERROR_CODES.CONFLICT,
    });
  }

  // 2. Base de datos Neo4j no disponible o sesión caída
  if (
    (err instanceof neo4j.Neo4jError &&
      (err.code === 'ServiceUnavailable' || err.code === 'SessionExpired')) ||
    err.code === 'ServiceUnavailable'
  ) {
    return res.status(503).json({
      error: 'La base de datos en la nube no está disponible. Intenta de nuevo.',
      code: ERROR_CODES.DB_UNAVAILABLE,
    });
  }

  // 2b. Errores SQLSTATE de PostgreSQL (incluyendo DB001/DB002 de funciones PL/pgSQL)
  if (!(err instanceof HttpError)) {
    const pgMapped = mapPgError(err);
    if (pgMapped) {
      return res.status(pgMapped.status).json({
        error: pgMapped.message,
        code: pgMapped.code,
      });
    }
  }

  // 3. Payload demasiado grande (express.json / express.raw limit o FileTooLargeError)
  if (err.type === 'entity.too.large' || err.status === 413 || err.statusCode === 413) {
    const message =
      err instanceof HttpError && err.message
        ? err.message
        : 'El archivo o los datos enviados superan el tamaño máximo permitido.';
    return res.status(413).json({
      error: message,
      code: ERROR_CODES.FILE_TOO_LARGE,
    });
  }

  // 4. JSON malformado en el cuerpo de la petición
  if (
    err.type === 'entity.parse.failed' ||
    (err instanceof SyntaxError && (err.status === 400 || err.statusCode === 400) && 'body' in err)
  ) {
    return res.status(400).json({
      error: 'El formato JSON enviado no es válido.',
      code: ERROR_CODES.VALIDATION,
    });
  }

  // 5. Error directo de Zod (por si algún flujo usa .parse en vez de validate)
  if (err.name === 'ZodError' || Array.isArray(err.issues)) {
    return res.status(400).json({
      error: 'Datos inválidos',
      code: ERROR_CODES.VALIDATION,
      details: formatZodIssues(err.issues),
    });
  }

  // 6. Errores de negocio (HttpError) o errores inesperados
  const rawStatus = Number.isInteger(err.status)
    ? err.status
    : Number.isInteger(err.statusCode)
      ? err.statusCode
      : 500;
  const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
  const code = err.code && err.code in ERROR_CODES ? err.code : defaultCodeForStatus(status);

  if (status >= 500) {
    // No se imprimen contraseñas, tokens ni stack traces en la respuesta al cliente
    console.error('[Error interno]:', err.message || 'Fallo inesperado');
  }

  const body = {
    error: status >= 500 ? 'Error interno del servidor' : err.message || 'Solicitud inválida',
    code,
  };
  if (status < 500 && err.details !== undefined) {
    body.details = err.details;
  }

  return res.status(status).json(body);
}
