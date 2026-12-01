// Explorador del mapa de conexiones (Neo4j): vista completa, conexiones cercanas y cómo se conectan dos personas.
import { lazy, Suspense, useEffect, useState } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import { usersApi } from '../../../services/usersApi.js';
import { cleanErrorMessage, showError } from '../../../shared/lib/alerts.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { DbBadge, ErrorState, Skeleton } from '../../../shared/ui/index.js';

const GraphCanvas = lazy(() => import('./GraphCanvas.jsx'));

export function AdminGraphTab() {
  const [mode, setMode] = useState('overview');
  const [graph, setGraph] = useState(null);
  const [highlight, setHighlight] = useState([]);
  const [info, setInfo] = useState('');
  const [depth, setDepth] = useState(2);
  const [loading, setLoading] = useState(true);
  const [graphError, setGraphError] = useState('');
  const users = useApi(usersApi.listPath());
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  async function load(fn) {
    setLoading(true);
    setGraphError('');
    try {
      await fn();
    } catch (e) {
      setGraphError(cleanErrorMessage(e));
      showError(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(async () => {
      setGraph(await adminApi.getGraphOverview());
      setInfo('Mapa de conexiones entre personas, proyectos, habilidades, etapas y reportes.');
    });
  }, []);

  const showNeighborhood = (node) =>
    load(async () => {
      setMode('neighborhood');
      setHighlight([]);
      setGraph(await adminApi.getGraphNeighborhood(node.key, depth));
      setInfo(
        `Conexiones cercanas de "${node.name}" a ${depth} paso(s). Haz clic en otro punto para explorar desde ahí.`
      );
    });

  const findPath = () =>
    load(async () => {
      const res = await adminApi.getGraphPath(from, to);
      setMode('path');
      setGraph(res);
      setHighlight(res.links.map((l) => l.id));
      setInfo(
        res.hops
          ? `Conexión más corta (${res.hops} pasos): ${res.steps.join(' · ')}`
          : 'No encontramos conexión entre esas dos personas.'
      );
    });

  const people = users.data ?? [];

  return (
    <div className="stack">
      <div className="card">
        <div className="row between">
          <div className="row">
            <button
              type="button"
              className={mode === 'overview' ? 'btn-primary' : ''}
              onClick={() =>
                load(async () => {
                  setMode('overview');
                  setHighlight([]);
                  setGraph(await adminApi.getGraphOverview());
                  setInfo('Vista completa del mapa de conexiones.');
                })
              }
            >
              Vista completa
            </button>
            <label style={{ margin: 0 }} htmlFor="g-depth">
              Pasos de cercanía
            </label>
            <select
              id="g-depth"
              value={depth}
              onChange={(e) => setDepth(Number(e.target.value))}
              style={{ width: 'auto' }}
            >
              <option value={1}>1 paso</option>
              <option value={2}>2 pasos</option>
              <option value={3}>3 pasos</option>
            </select>
          </div>

          <div className="row">
            <select
              value={from}
              aria-label="Persona origen"
              onChange={(e) => setFrom(e.target.value)}
              style={{ width: 'auto' }}
            >
              <option value="">Desde…</option>
              {people.map(({ user: u }) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            <select
              value={to}
              aria-label="Persona destino"
              onChange={(e) => setTo(e.target.value)}
              style={{ width: 'auto' }}
            >
              <option value="">Hasta…</option>
              {people.map(({ user: u }) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!from || !to || from === to}
              onClick={findPath}
            >
              Ver cómo se conectan
            </button>
          </div>
        </div>
        <div className="row between" style={{ marginTop: '0.6rem' }}>
          <p className="muted small" style={{ margin: 0 }}>
            {info} Haz clic en cualquier punto para ver sus conexiones cercanas.
          </p>
          <DbBadge engine="neo4j" />
        </div>
      </div>

      {loading && !graph ? (
        <div className="card">
          <Skeleton rows={6} />
        </div>
      ) : graphError && !graph ? (
        <div className="card">
          <ErrorState
            title="No pudimos cargar el mapa de conexiones"
            message={graphError}
            onRetry={() =>
              load(async () => {
                setGraph(await adminApi.getGraphOverview());
                setInfo('Mapa de conexiones entre personas, proyectos, habilidades, etapas y reportes.');
              })
            }
          />
        </div>
      ) : graph ? (
        <Suspense
          fallback={
            <div className="card">
              <Skeleton rows={6} />
            </div>
          }
        >
          <GraphCanvas data={graph} highlight={highlight} onNodeClick={showNeighborhood} />
        </Suspense>
      ) : null}
    </div>
  );
}
