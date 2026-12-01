// Página de solicitud de recuperación de contraseña (/forgot) con titular estilo marcatexto dorado.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../../../services/authApi.js';
import { useAction } from '../../../shared/hooks/useAction.js';
import '../auth.css';

export default function ForgotPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, run } = useAction();

  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      await authApi.forgotPassword(email);
      setSent(true);
    });
  };

  return (
    <div className="page">
      <form className="card auth-box" onSubmit={submit}>
        <span className="auth-tape">Recuperación de acceso</span>
        <h1>
          Recuperar <span className="hl-gold">contraseña</span>
        </h1>
        {sent ? (
          <p>
            Si el correo está registrado, te enviamos un enlace para elegir una nueva contraseña.
            Vence en 30 minutos.
          </p>
        ) : (
          <>
            <p className="muted">Escribe tu correo y te enviaremos un enlace de recuperación.</p>
            <div className="field">
              <label htmlFor="femail">Correo electrónico</label>
              <input
                id="femail"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
            <button type="submit" className="btn-primary btn-block" disabled={busy}>
              {busy ? 'Enviando…' : 'Enviar enlace'}
            </button>
          </>
        )}
        <p className="small" style={{ marginTop: '1rem', marginBottom: 0 }}>
          <Link to="/login">Volver a iniciar sesión</Link>
        </p>
      </form>
    </div>
  );
}
