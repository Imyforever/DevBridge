// Selector de habilidades agrupadas por categoría con nivel de dominio (1 a 5).
import { useState } from 'react';
import { usersApi } from '../../services/usersApi.js';
import { useApi } from '../hooks/useApi.js';
import { Skeleton } from './Skeleton.jsx';

export function SkillPicker({ value = [], onChange, withLevel = 'minLevel' }) {
  const { data: skills, loading } = useApi(usersApi.skillsPath());
  const [q, setQ] = useState('');
  const selected = new Map(value.map((s) => [s.name, s[withLevel] ?? 1]));

  const toggle = (name) => {
    const next = new Map(selected);
    if (next.has(name)) next.delete(name);
    else next.set(name, withLevel === 'level' ? 3 : 2);
    onChange([...next].map(([n, l]) => ({ name: n, [withLevel]: l })));
  };

  const setLevel = (name, l) =>
    onChange(value.map((s) => (s.name === name ? { ...s, [withLevel]: Number(l) } : s)));

  if (loading) return <Skeleton rows={2} />;

  const byCat = {};
  for (const s of skills ?? []) {
    if (s.skill.name.toLowerCase().includes(q.toLowerCase())) {
      (byCat[s.skill.category] ??= []).push(s.skill.name);
    }
  }

  return (
    <div>
      <input
        placeholder="Buscar tecnología…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Buscar tecnología"
        style={{ marginBottom: '0.65rem' }}
      />
      {Object.entries(byCat).map(([cat, names]) => (
        <div key={cat} style={{ marginBottom: '0.5rem' }}>
          <div className="muted small" style={{ marginBottom: '0.2rem' }}>
            {cat}
          </div>
          {names.map((n) => (
            <span key={n} className={`chip selectable ${selected.has(n) ? 'ok' : ''}`}>
              <button
                type="button"
                className="chip-btn"
                aria-pressed={selected.has(n)}
                onClick={() => toggle(n)}
              >
                {n}
              </button>
              {selected.has(n) && (
                <select
                  value={selected.get(n)}
                  onChange={(e) => setLevel(n, e.target.value)}
                  aria-label={`Nivel de ${n}`}
                  className="chip-select"
                >
                  {[1, 2, 3, 4, 5].map((l) => (
                    <option key={l} value={l}>
                      nivel {l}
                    </option>
                  ))}
                </select>
              )}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
