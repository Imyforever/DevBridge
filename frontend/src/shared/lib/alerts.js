// Centralización de alertas, confirmaciones y errores amigables con SweetAlert2.
import Swal from 'sweetalert2';

// Títulos amigables por código de contrato API (nunca mostrar códigos HTTP ni "Error 404")
const TITLES_BY_CODE = {
  NOT_FOUND: 'No encontrado',
  FORBIDDEN: 'No tienes permiso',
  UNAUTHORIZED: 'Tu sesión terminó',
  VALIDATION: 'Revisa los datos',
  CONFLICT: 'Dato ya registrado',
  RATE_LIMIT: 'Espera un momento',
  SERVER: 'Algo salió mal',
  DB_UNAVAILABLE: 'Servicio no disponible',
  LINK_INVALID: 'Este enlace no es válido',
  LINK_EXPIRED: 'Este enlace ya venció',
  PENDING_APPROVAL: 'Tu cuenta está en revisión',
  FILE_INVALID: 'Archivo no válido',
  FILE_TOO_LARGE: 'Archivo muy pesado',
  NETWORK_ERROR: 'Sin conexión',
  SALDO_INSUFICIENTE: 'Saldo insuficiente',
  RETIRO_YA_RESUELTO: 'Retiro ya resuelto',
  CONFLICTO_VERSION: 'El proyecto fue modificado',
};

function isReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

// Limpia cualquier referencia accidental a códigos HTTP numéricos como "Error 404"
export function cleanErrorMessage(raw, fallback = 'Ocurrió un problema inesperado. Intenta de nuevo.') {
  if (!raw) return fallback;
  const text = typeof raw === 'string' ? raw : raw.message || raw.error || '';
  const cleaned = text.replace(/\bError\s+\d{3}\b/gi, '').trim();
  return cleaned || fallback;
}

function baseConfig(danger = false) {
  const noMotion = isReducedMotion();
  return {
    buttonsStyling: false,
    reverseButtons: true,
    customClass: {
      popup: 'swal-popup',
      title: 'swal-title',
      htmlContainer: 'swal-text',
      actions: 'swal-actions',
      confirmButton: danger ? 'btn btn-danger-solid' : 'btn btn-primary',
      cancelButton: 'btn',
      input: 'swal-input',
    },
    ...(noMotion
      ? {
          showClass: { popup: '' },
          hideClass: { popup: '' },
        }
      : {}),
  };
}

/** Muestra un diálogo de error amigable según el código devuelto por el servidor. */
export async function showError(err, fallbackMsg) {
  const code = typeof err === 'object' && err !== null ? err.code : undefined;
  const isOffline =
    code === 'NETWORK_ERROR' ||
    (typeof err === 'object' && err !== null && err.status === 0) ||
    (typeof navigator !== 'undefined' && navigator.onLine === false);
  const title = isOffline
    ? TITLES_BY_CODE.NETWORK_ERROR
    : TITLES_BY_CODE[code] || 'Algo salió mal';
  const text = cleanErrorMessage(err, fallbackMsg);

  await Swal.fire({
    ...baseConfig(false),
    icon: code === 'PENDING_APPROVAL' || code === 'RATE_LIMIT' ? 'info' : 'warning',
    title,
    text,
    confirmButtonText: 'Entendido',
  });
}

/** Diálogo de confirmación accesible con botones propios del sistema de diseño. */
export async function confirm({
  title = '¿Estás seguro?',
  message = '',
  confirmLabel = 'Aceptar',
  cancelLabel = 'Cancelar',
  danger = false,
} = {}) {
  const res = await Swal.fire({
    ...baseConfig(danger),
    icon: danger ? 'warning' : 'question',
    title,
    text: message,
    showCancelButton: true,
    confirmButtonText: confirmLabel,
    cancelButtonText: cancelLabel,
  });
  return Boolean(res.isConfirmed);
}

/** Diálogo para capturar un motivo o comentario (obligatorio u opcional). */
export async function promptText({
  title = 'Escribe un comentario',
  message = '',
  placeholder = '',
  confirmLabel = 'Guardar',
  cancelLabel = 'Cancelar',
  required = false,
  danger = false,
} = {}) {
  const res = await Swal.fire({
    ...baseConfig(danger),
    title,
    text: message,
    input: 'textarea',
    inputPlaceholder: placeholder,
    showCancelButton: true,
    confirmButtonText: confirmLabel,
    cancelButtonText: cancelLabel,
    inputValidator: (value) => {
      if (required && !String(value || '').trim()) {
        return 'Por favor escribe un motivo para continuar.';
      }
      return null;
    },
  });
  if (!res.isConfirmed) return null;
  return String(res.value || '').trim();
}

/** Muestra un aviso breve de éxito. */
export async function success(title, text = '') {
  await Swal.fire({
    ...baseConfig(false),
    icon: 'success',
    title,
    text: text || undefined,
    timer: 2200,
    showConfirmButton: false,
  });
}
