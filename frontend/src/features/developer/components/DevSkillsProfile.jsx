// Editor del perfil técnico de habilidades y disponibilidad del programador.
import { useState } from 'react';
import { usersApi } from '../../../services/usersApi.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { useAction } from '../../../shared/hooks/useAction.js';
import { SkillPicker } from '../../../shared/ui/index.js';

export function DevSkillsProfile({ onSaved }) {
  const { user, notify } = useAuth();
  const [skills, setSkills] = useState(
    (user.skills ?? []).map((s) => ({ name: s.name, level: s.level }))
  );
  const [available, setAvailable] = useState(user.available ?? true);
  const { busy, run } = useAction();

  const save = () =>
    run(async () => {
      await usersApi.updateMySkills(skills);
      await usersApi.updateMe({ available });
      notify('Habilidades guardadas', 'success');
      onSaved?.();
    });

  return (
    <div className="card">
      <h2>
        Mis <span className="hl-gold">habilidades</span>
      </h2>
      <p className="muted small">
        Tus habilidades y su nivel (1 a 5) definen qué proyectos te recomendamos.
      </p>
      <div className="field">
        <label className="check">
          <input
            type="checkbox"
            checked={Boolean(available)}
            onChange={(e) => setAvailable(e.target.checked)}
          />
          <span>Disponible para nuevos proyectos</span>
        </label>
      </div>
      <SkillPicker value={skills} onChange={setSkills} withLevel="level" />
      <button
        type="button"
        className="btn-primary"
        style={{ marginTop: '1rem' }}
        disabled={busy}
        onClick={save}
      >
        {busy ? 'Guardando…' : 'Guardar habilidades'}
      </button>
    </div>
  );
}
