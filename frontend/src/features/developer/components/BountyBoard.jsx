// Bolsa de proyectos abiertos (Bounty Board) con SpotlightCard, filtro de afinidad y enlaces opacos (/proyecto/:ref).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { money, date } from '../../../shared/lib/format.js';
import { usePaged } from '../../../shared/hooks/usePaged.jsx';
import SpotlightCard from '../../../shared/reactbits/SpotlightCard/SpotlightCard.jsx';
import { Skeleton, EmptyState, ErrorState, PhaseStepper } from '../../../shared/ui/index.js';

export function BountyBoard({ bounties, loading, error, onRetry, busy, onClaim }) {
  const [q, setQ] = useState('');
  const [onlyFit, setOnlyFit] = useState(false);

  const board = (bounties ?? []).filter(
    ({ project: p, coverage }) =>
      (!onlyFit || coverage >= 50) &&
      (p.title + ' ' + (p.description ?? '')).toLowerCase().includes(q.toLowerCase())
  );
  const { slice: boardPage, pager: boardPager } = usePaged(board, 9);

  return (
    <div className="stack">
      <div className="row">
        <input
          placeholder="Buscar proyectos…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Buscar proyectos"
          style={{ maxWidth: 340 }}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={onlyFit}
            onChange={(e) => setOnlyFit(e.target.checked)}
          />
          <span>Solo los que encajan 50% o más</span>
        </label>
      </div>

      {loading && !bounties ? (
        <div className="grid grid-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card">
              <Skeleton rows={4} />
            </div>
          ))}
        </div>
      ) : error && !bounties ? (
        <div className="card">
          <ErrorState
            title="No pudimos cargar la bolsa de proyectos"
            message={error}
            onRetry={onRetry}
          />
        </div>
      ) : boardPage.length ? (
        <div className="grid grid-3">
          {boardPage.map(({ project: p, coverage, skills, missing }) => (
            <SpotlightCard key={p.id} spotlightColor="var(--mat-green)">
              <div className="row between" style={{ alignItems: 'flex-start' }}>
                <div>
                  <strong style={{ fontSize: 'var(--fs-20)', fontFamily: 'var(--font-display)' }}>
                    {p.title}
                  </strong>
                  <PhaseStepper currentPhase={p.phase ?? 'PUBLICADO'} compact />
                </div>
                <span className="bounty-tag">{money(p.netPay)}</span>
              </div>

              <p className="muted small" style={{ margin: 0 }}>
                {p.description?.slice(0, 120)}
                {p.description?.length > 120 ? '…' : ''}
              </p>

              <div>
                {skills.map((s) => (
                  <span key={s} className={`chip ${missing.includes(s) ? 'miss' : 'ok'}`}>
                    {s}
                  </span>
                ))}
              </div>

              <div>
                <div className="row between small" style={{ marginBottom: '0.25rem' }}>
                  <span>Encaje con tus habilidades</span>
                  <strong className="tabular">{coverage}%</strong>
                </div>
                <div className="progress">
                  <div style={{ width: `${coverage}%` }} />
                </div>
              </div>

              <div
                className="row between"
                style={{ marginTop: 'auto', paddingTop: '0.5rem', borderTop: '1px solid var(--line)' }}
              >
                <span className="muted small">Entrega: {date(p.deadline)}</span>
                <div className="row">
                  <Link to={`/proyecto/${p.ref || p.id}`} className="btn btn-sm">
                    Ver
                  </Link>
                  <button
                    type="button"
                    className="btn-sm btn-primary"
                    disabled={busy}
                    onClick={() => onClaim(p.id)}
                  >
                    Reclamar
                  </button>
                </div>
              </div>
            </SpotlightCard>
          ))}
        </div>
      ) : (
        <div className="card">
          <EmptyState
            icon="Briefcase"
            title="No hay proyectos que coincidan"
            description="Te avisaremos al instante cuando se publique uno nuevo."
          />
        </div>
      )}

      {boardPager}
    </div>
  );
}
