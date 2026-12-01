// Panel destacado de cotización rápida con cifras animadas mediante CountUp y SpotlightCard.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../../../services/adminApi.js';
import { showError } from '../../../shared/lib/alerts.js';
import { ESTIMATE_FEATURES, PROJECT_CATEGORIES } from '../../../shared/lib/constants.js';
import CountUp from '../../../shared/reactbits/CountUp/CountUp.jsx';
import SpotlightCard from '../../../shared/reactbits/SpotlightCard/SpotlightCard.jsx';

export function QuickEstimator() {
  const [form, setForm] = useState({ type: 'web', features: [], urgency: 'normal' });
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);

  const toggle = (f) =>
    setForm((s) => ({
      ...s,
      features: s.features.includes(f)
        ? s.features.filter((x) => x !== f)
        : [...s.features, f],
    }));

  async function calc(e) {
    e.preventDefault();
    setBusy(true);
    try {
      setQuote(await adminApi.estimateProject(form));
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SpotlightCard spotlightColor="var(--mat-green)" aria-labelledby="cotizador-heading">
      <div className="grid grid-2" style={{ alignItems: 'stretch' }}>
        <form onSubmit={calc}>
          <h2 id="cotizador-heading" style={{ fontSize: 'var(--fs-25)' }}>
            Calcula el <span className="hl-gold">costo</span> aproximado
          </h2>
          <p className="muted">Elige lo que necesitas y mira un estimado al instante.</p>

          <div className="field">
            <label htmlFor="est-type">¿Qué quieres construir?</label>
            <select
              id="est-type"
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
            >
              {PROJECT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>¿Qué debe incluir?</label>
            <div>
              {ESTIMATE_FEATURES.map(([k, l]) => {
                const active = form.features.includes(k);
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={active}
                    className={`chip ${active ? 'ok' : ''}`}
                    style={{ cursor: 'pointer', minHeight: 36 }}
                    onClick={() => toggle(k)}
                  >
                    {l}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field">
            <label htmlFor="est-urgency">¿Qué tan pronto lo necesitas?</label>
            <select
              id="est-urgency"
              value={form.urgency}
              onChange={(e) => setForm({ ...form, urgency: e.target.value })}
            >
              <option value="normal">Tiempo normal</option>
              <option value="urgente">Lo antes posible</option>
            </select>
          </div>

          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Calculando…' : 'Ver estimado'}
          </button>
        </form>

        <div className="quote-result-box" aria-live="polite">
          <h2>Inversión estimada</h2>
          {quote ? (
            <>
              <div className="quote-price tabular">
                <CountUp to={quote.min} prefix="$" separator="," /> –{' '}
                <CountUp to={quote.max} prefix="$" separator="," /> MXN
              </div>
              <p className="muted" style={{ margin: 0 }}>
                Tiempo aproximado:{' '}
                <strong>
                  <CountUp to={quote.weeks} /> semanas
                </strong>
                .
              </p>
              <p style={{ margin: 0 }}>
                Crea tu cuenta para enviarnos tu idea. La revisamos sin costo y te damos un precio
                final.
              </p>
              <div className="row" style={{ marginTop: '0.5rem' }}>
                <Link to="/register" className="btn btn-primary">
                  Enviar mi solicitud
                </Link>
              </div>
            </>
          ) : (
            <p className="muted" style={{ margin: 0 }}>
              Selecciona el tipo de proyecto y las funciones para conocer el rango en pesos
              mexicanos.
            </p>
          )}
        </div>
      </div>
    </SpotlightCard>
  );
}
