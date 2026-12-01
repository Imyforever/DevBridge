// Cliente HTTP de la API, carga/descarga binaria de CV y suscripción SSE en tiempo real.
// Seguridad: el access token vive solo en memoria; la sesión larga se renueva con cookie httpOnly.

let accessToken = null;
let refreshing = null;
const listeners = new Set();

export const setAccessToken = (t) => {
  accessToken = t;
};

export const onSessionLost = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const CSRF = { 'X-DevBridge-Client': '1' };
const NO_REFRESH = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot',
  '/auth/reset',
]);

// Crea un error normalizado con { message, code, status } sin números HTTP ni trazas
function buildError(data, status = 0) {
  if (!status) {
    const netErr = new Error('No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.');
    netErr.code = 'NETWORK_ERROR';
    netErr.status = 0;
    return netErr;
  }
  const detail = data?.details
    ?.map((d) => d.mensaje || d.message)
    .filter(Boolean)
    .join(' · ');
  const base = data?.error || 'No pudimos completar tu solicitud. Intenta de nuevo.';
  const err = new Error(detail ? `${base}: ${detail}` : base);
  err.code = data?.code || 'SERVER';
  err.status = status;
  err.details = data?.details;
  return err;
}

/** Renueva el access token usando la cookie de sesión (una sola petición concurrente). */
export function refreshSession() {
  refreshing ??= fetch('/api/auth/refresh', {
    method: 'POST',
    credentials: 'same-origin',
    headers: CSRF,
  })
    .then(async (res) => {
      if (!res.ok) throw buildError({ error: 'Tu sesión terminó.', code: 'UNAUTHORIZED' }, res.status);
      const data = await res.json();
      accessToken = data.accessToken;
      return data;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function rawFetch(path, options, retry = true) {
  const headers = { ...CSRF, ...(options.headers || {}) };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res;
  try {
    res = await fetch(`/api${path}`, {
      ...options,
      headers,
      credentials: 'same-origin',
    });
  } catch {
    throw buildError(null, 0);
  }

  if (res.status === 401 && retry && !NO_REFRESH.has(path)) {
    try {
      await refreshSession();
      return rawFetch(path, options, false);
    } catch {
      accessToken = null;
      listeners.forEach((fn) => fn());
    }
  }
  return res;
}

export async function api(path, { method = 'GET', body, retry = true } = {}) {
  const headers = body !== undefined ? { 'Content-Type': 'application/json' } : {};
  const res = await rawFetch(
    path,
    {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    },
    retry
  );

  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw buildError(data, res.status);
  return data;
}

/** Sube un archivo PDF binario (máximo 5 MB) con encabezado opcional X-File-Name. */
export async function apiUpload(path, file, extraHeaders = {}) {
  const res = await rawFetch(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/pdf', ...extraHeaders },
    body: file,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw buildError(data, res.status);
  return data;
}

/** Descarga un archivo binario autenticado (ej. CV en PDF) convirtiéndolo en Blob. */
export async function apiBlob(path) {
  const res = await rawFetch(path, { method: 'GET' });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw buildError(data, res.status);
  }
  return {
    blob: await res.blob(),
    disposition: res.headers.get('content-disposition') || '',
  };
}

/** Suscripción a eventos en tiempo real (SSE) con reconexión automática. */
export function subscribe(handlers) {
  let es = null;
  let closed = false;
  let retryTimer = null;

  async function connect() {
    try {
      const { ticket } = await api('/events/ticket', { method: 'POST' });
      if (closed) return;
      es = new EventSource(`/api/events?ticket=${encodeURIComponent(ticket)}`);
      for (const [event, fn] of Object.entries(handlers)) {
        es.addEventListener(event, (e) => fn(JSON.parse(e.data)));
      }
      es.onerror = () => {
        es.close();
        if (!closed) retryTimer = setTimeout(connect, 5000);
      };
    } catch {
      if (!closed) retryTimer = setTimeout(connect, 10000);
    }
  }

  connect();
  return () => {
    closed = true;
    clearTimeout(retryTimer);
    es?.close();
  };
}
