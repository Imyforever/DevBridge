// Formulario de cambio de contraseña desde Mi cuenta.
import { useState } from 'react';
import { authApi } from '../../../services/authApi.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { useAction } from '../../../shared/hooks/useAction.js';
import { PasswordField, passwordStrength } from '../../auth/components/PasswordField.jsx';

export function ChangePasswordForm() {
  const { notify } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const { busy, run } = useAction();

  const save = (e) => {
    e.preventDefault();
    run(async () => {
      await authApi.changePassword(current, next);
      setCurrent('');
      setNext('');
      notify('Contraseña actualizada. Cerramos tus otras sesiones por seguridad.', 'success');
    });
  };

  return (
    <form className="card" onSubmit={save}>
      <h2>
        Cambiar <span className="hl-gold">contraseña</span>
      </h2>
      <div className="field">
        <label htmlFor="cur">Contraseña actual</label>
        <input
          id="cur"
          type="password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          required
          autoComplete="current-password"
        />
      </div>
      <PasswordField id="next-pwd" value={next} onChange={setNext} label="Nueva contraseña" />
      <button
        type="submit"
        className="btn-primary"
        disabled={busy || !passwordStrength(next).valid}
      >
        {busy ? 'Actualizando…' : 'Cambiar contraseña'}
      </button>
    </form>
  );
}
