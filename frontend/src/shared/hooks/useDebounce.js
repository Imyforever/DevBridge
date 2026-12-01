// Hook para retrasar la actualización de un valor de búsqueda o filtro (debounce).
import { useState, useEffect } from 'react';

export function useDebounce(value, delay = 200) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);

  return debounced;
}
