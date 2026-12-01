// Hook para cargar datos de la API con estado de carga, error normalizado y recarga manual.
import { useState, useEffect, useCallback } from 'react';
import { api } from '../../services/http.js';
import { cleanErrorMessage } from '../lib/alerts.js';

export function useApi(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [errorObj, setErrorObj] = useState(null);
  const [loading, setLoading] = useState(Boolean(path));

  const load = useCallback(async () => {
    if (!path) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setData(await api(path));
      setError(null);
      setErrorObj(null);
    } catch (e) {
      setError(cleanErrorMessage(e));
      setErrorObj(e);
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, error, errorObj, loading, reload: load, setData };
}
