// Hook de paginación del lado del cliente con controles accesibles.
import { useState, useEffect } from 'react';

export function usePaged(items, size = 10) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil((items?.length ?? 0) / size));

  useEffect(() => {
    if (page > pages) setPage(1);
  }, [pages, page]);

  const slice = (items ?? []).slice((page - 1) * size, page * size);
  const pager =
    pages > 1 ? (
      <nav className="pager" aria-label="Paginación">
        <button className="btn-sm" disabled={page === 1} onClick={() => setPage(page - 1)}>
          Anterior
        </button>
        <span className="muted small tabular">
          Página {page} de {pages}
        </span>
        <button className="btn-sm" disabled={page === pages} onClick={() => setPage(page + 1)}>
          Siguiente
        </button>
      </nav>
    ) : null;

  return { slice, pager, page, pages, setPage };
}
