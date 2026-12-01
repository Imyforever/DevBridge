// Campo de contraseña con medidor visual de fortaleza y botón para mostrar/ocultar.
import { useState } from 'react';
import { Icon } from '../../../shared/ui/index.js';

export function passwordStrength(p = '') {
  let score = 0;
  if (p.length >= 8) score++;
  if (p.length >= 12) score++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++;
  if (/\d/.test(p)) score++;
  if (/[^A-Za-z0-9]/.test(p)) score++;
  const valid = p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);
  const label = !p
    ? ''
    : !valid
    ? 'Muy débil'
    : score <= 2
    ? 'Aceptable'
    : score <= 3
    ? 'Buena'
    : 'Muy segura';
  return { score, valid, label };
}

export function PasswordField({
  id = 'pwd',
  value,
  onChange,
  label = 'Contraseña',
  autoComplete = 'new-password',
}) {
  const [show, setShow] = useState(false);
  const s = passwordStrength(value);
  const helpId = `${id}-help`;

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-group">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          minLength={8}
          maxLength={72}
          autoComplete={autoComplete}
          aria-describedby={helpId}
        />
        <button
          type="button"
          className="btn-sm"
          onClick={() => setShow(!show)}
          aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        >
          <Icon name={show ? 'EyeOff' : 'Eye'} size={16} />
          <span>{show ? 'Ocultar' : 'Ver'}</span>
        </button>
      </div>
      <div className="strength" aria-hidden="true">
        <div style={{ width: `${(s.score / 5) * 100}%` }} className={s.valid ? 'ok' : 'bad'} />
      </div>
      <div id={helpId} className="field-hint">
        {s.label ? `${s.label} · ` : ''}Mínimo 8 caracteres, con letras y números.
      </div>
    </div>
  );
}
