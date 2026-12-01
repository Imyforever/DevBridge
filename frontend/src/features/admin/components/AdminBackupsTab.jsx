// Pestaña de Respaldos (PostgreSQL + Neo4j): disparo manual, auto-refresco cada 3 s y copia de SHA-256.
import { useEffect, useState } from 'react';
import { backupApi } from '../../../services/backupApi.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { usePaged } from '../../../shared/hooks/usePaged.jsx';
import { showError } from '../../../shared/lib/alerts.js';
import { dateTime, formatBytes, formatDuration, shortHash } from '../../../shared/lib/format.js';
import {
  DbBadge,
  EmptyState,
  ErrorState,
  Icon,
  Skeleton,
  StatusBadge,
} from '../../../shared/ui/index.js';

export function AdminBackupsTab() {
  const { notify } = useAuth();
  const { data, loading, error, reload } = useApi(backupApi.backupsPath());
  const { slice, pager } = usePaged(data, 15);

  const [triggering, setTriggering] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const hasInProgress = Array.isArray(data) && data.some((b) => b.estado === 'EN_CURSO');

  useEffect(() => {
    if (!hasInProgress) return undefined;
    const timer = setInterval(() => {
      reload();
    }, 3000);
    return () => clearInterval(timer);
  }, [hasInProgress, reload]);

  async function handleTriggerBackup() {
    setTriggering(true);
    try {
      await backupApi.triggerBackup();
      notify('Respaldo iniciado en segundo plano.', 'success');
      reload();
    } catch (err) {
      showError(err);
    } finally {
      setTriggering(false);
    }
  }

  async function handleCopyHash(id, hash) {
    if (!hash) return;
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      notify('No se pudo copiar el hash al portapapeles.', 'warn');
    }
  }

  return (
    <div className="card stack">
      <div className="row between">
        <div className="row">
          <h2 style={{ margin: 0 }}>Respaldos</h2>
          <DbBadge engine="postgresql" />
          <DbBadge engine="neo4j" />
        </div>
        <div className="row">
          <button type="button" className="btn-sm" onClick={reload} disabled={loading}>
            <Icon name="RefreshCw" size={15} />
            <span>Actualizar</span>
          </button>
          <button
            type="button"
            className="btn-sm btn-primary"
            onClick={handleTriggerBackup}
            disabled={triggering}
          >
            <Icon name="HardDrive" size={15} />
            <span>{triggering ? 'Iniciando…' : 'Respaldar ahora'}</span>
          </button>
        </div>
      </div>

      <div className="row between">
        <p className="muted small" style={{ margin: 0 }}>
          Historial de respaldos de PostgreSQL y Neo4j con verificación de integridad SHA-256.
        </p>
        {hasInProgress && (
          <span className="badge st-EN_CURSO" aria-live="polite">
            <Icon name="Activity" size={14} />
            <span>Respaldo en curso · actualizando cada 3 s</span>
          </span>
        )}
      </div>

      {loading && !data ? (
        <Skeleton rows={5} />
      ) : error && !data ? (
        <ErrorState
          title="No pudimos cargar los respaldos"
          message={error}
          onRetry={reload}
        />
      ) : slice.length ? (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Motor</th>
                  <th>Archivo</th>
                  <th>Tamaño</th>
                  <th>SHA-256</th>
                  <th>Destino</th>
                  <th>Estado</th>
                  <th>Duración</th>
                  <th>Error</th>
                </tr>
              </thead>
              <tbody>
                {slice.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <DbBadge engine={b.motor} />
                    </td>
                    <td>
                      <code>{b.archivo || '—'}</code>
                    </td>
                    <td className="small tabular">{formatBytes(b.tamanoBytes)}</td>
                    <td className="small">
                      {b.sha256 ? (
                        <span className="row" style={{ gap: '0.35rem', flexWrap: 'nowrap' }}>
                          <code title={b.sha256}>{shortHash(b.sha256, 12)}</code>
                          <button
                            type="button"
                            className="btn-icon"
                            style={{ minWidth: 32, minHeight: 32 }}
                            onClick={() => handleCopyHash(b.id, b.sha256)}
                            aria-label={`Copiar SHA-256 de ${b.archivo || b.motor}`}
                            title="Copiar SHA-256 completo"
                          >
                            <Icon name={copiedId === b.id ? 'Check' : 'Copy'} size={14} />
                          </button>
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="small">{b.destino || '—'}</td>
                    <td>
                      <StatusBadge value={b.estado} />
                    </td>
                    <td className="small tabular">
                      <div>{formatDuration(b.iniciadoEn, b.terminadoEn)}</div>
                      <div className="muted" style={{ fontSize: '12px' }}>
                        {dateTime(b.iniciadoEn)}
                      </div>
                    </td>
                    <td className="small">
                      {b.error ? (
                        <span style={{ color: 'var(--danger)' }}>{b.error}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pager}
        </>
      ) : (
        <EmptyState
          icon="HardDrive"
          title="No hay respaldos registrados"
          description="Presiona «Respaldar ahora» para generar el primer respaldo de ambas bases de datos."
        />
      )}
    </div>
  );
}
