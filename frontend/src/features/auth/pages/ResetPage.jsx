// Página de restablecimiento de contraseña mediante enlace de correo (/reset) con titular estilo marcatexto.
import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { authApi } from '../../../services/authApi.js';
import { success } from '../../../shared/lib/alerts.js';
import { useAction } from '../../../shared/hooks/useAction.js';
import { PasswordField, passwordStrength } from '../components/PasswordField.jsx';
import '../auth.css';

export default function ResetPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [password, setPassword] = useState('');
  const { busy, run } = useAction();
  const token = params.get('token') || '';

  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      await authApi.resetPassword(token, password);
      await success('Contraseña actualizada', 'Ya puedes iniciar sesión con tu nueva contraseña.');
      nav('/login');
    });
  };

  return (
    <div className="page">
      <form className="card auth-box" onSubmit={submit}>
        <span className="auth-tape">Restablecer acceso</span>
        <h1>
          Nueva <span className="hl-gold">contraseña</span>
        </h1>
        {!token ? (
          <div className="stack">
            <p className="muted">Este enlace está incompleto o ya venció. Solicita uno nuevo.</p>
            <Link to="/forgot" className="btn btn-primary">
              Pedir nuevo enlace
            </Link>
          </div>
        ) : (
          <>
            <PasswordField value={password} onChange={setPassword} label="Nueva contraseña" />
            <button
              type="submit"
              className="btn-primary btn-block"
              disabled={busy || !passwordStrength(password).valid}
            >
              {busy ? 'Guardando…' : 'Guardar contraseña'}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
