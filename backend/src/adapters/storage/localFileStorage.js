// Guarda los CV en PDF fuera de carpetas públicas (backend/storage/cv/<uuid>.pdf)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { badRequest } from '../../utils/errors.js';

const DEFAULT_CV_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../storage/cv',
);

const UUID_PDF_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.pdf$/i;

// Verifica que el nombre sea exactamente <uuid>.pdf para evitar path traversal
export function assertSafePdfKey(key) {
  if (typeof key !== 'string' || key.length === 0) {
    throw badRequest('Identificador de archivo inválido');
  }
  const clean = path.basename(key);
  if (clean !== key || key.includes('/') || key.includes('\\') || key.includes('..') || !UUID_PDF_REGEX.test(clean)) {
    throw badRequest('Identificador de archivo inválido');
  }
  return clean;
}

export function createLocalFileStorage({ baseDir = DEFAULT_CV_DIR } = {}) {
  const rootDir = path.resolve(baseDir);

  function resolveSafePath(key) {
    const safeName = assertSafePdfKey(key);
    const fullPath = path.resolve(rootDir, safeName);
    // Verifica que la ruta resuelta quede dentro de rootDir
    if (!fullPath.startsWith(rootDir + path.sep)) {
      throw badRequest('Ruta de archivo no permitida');
    }
    return { safeName, fullPath };
  }

  return {
    mode: 'local',

    async save(buffer) {
      if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array)) {
        throw badRequest('Contenido binario inválido');
      }
      const key = `${crypto.randomUUID()}.pdf`;
      const { safeName, fullPath } = resolveSafePath(key);
      await fs.promises.mkdir(rootDir, { recursive: true });
      await fs.promises.writeFile(fullPath, Buffer.from(buffer), { mode: 0o600 });
      return { key: safeName };
    },

    async read(key) {
      const { fullPath } = resolveSafePath(key);
      try {
        return await fs.promises.readFile(fullPath);
      } catch (err) {
        if (err?.code === 'ENOENT') return null;
        throw err;
      }
    },

    async remove(key) {
      const { fullPath } = resolveSafePath(key);
      try {
        await fs.promises.unlink(fullPath);
        return true;
      } catch (err) {
        if (err?.code === 'ENOENT') return false;
        throw err;
      }
    },
  };
}

export function createInMemoryFileStorage() {
  const files = new Map();
  return {
    mode: 'memory',
    files,

    async save(buffer) {
      if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array)) {
        throw badRequest('Contenido binario inválido');
      }
      const key = assertSafePdfKey(`${crypto.randomUUID()}.pdf`);
      files.set(key, Buffer.from(buffer));
      return { key };
    },

    async read(key) {
      const safeName = assertSafePdfKey(key);
      return files.get(safeName) ?? null;
    },

    async remove(key) {
      const safeName = assertSafePdfKey(key);
      return files.delete(safeName);
    },
  };
}
