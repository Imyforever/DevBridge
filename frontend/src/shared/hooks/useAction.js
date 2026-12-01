// Hook para ejecutar una acción asíncrona mostrando estado ocupado y alertas amigables con SweetAlert2.
import { useState, useCallback } from 'react';
import { showError, cleanErrorMessage } from '../lib/alerts.js';

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(async (fn) => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      const msg = cleanErrorMessage(e);
      setError(msg);
      showError(e);
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, error, setError, run };
}
