// Página de inicio de sesión (/login) sobre tapete de corte verde con regla, hoja de papel y RotatingText.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext.jsx';
import { useAction } from '../../../shared/hooks/useAction.js';
import { ROTATING_PHRASES, RULER_LEFT, RULER_TOP } from '../../../shared/lib/constants.js';
import RotatingText from '../../../shared/reactbits/RotatingText/RotatingText.jsx';
import '../auth.css';

const DEMO = import.meta.env.DEV
  ? [
      ['Administrador', 'admin@devbridge.mx'],
      ['Cliente', 'mariana@cafeteriaelparque.mx'],
      ['Programador', 'luis@devbridge.mx'],
      ['Prueba (cliente + programador)', 'prueba@devbridge.mx'],
    ]
  : [];

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, run } = useAction();

  const submit = (e) => {
    e.preventDefault();
    run(() => login(email, password));
  };

  return (
    <div className="page">
      <section className="auth-mat" aria-label="Mesa de trabajo de inicio de sesión">
        <div className="mat-ruler-top" aria-hidden="true">
          {RULER_TOP.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>
        <div className="mat-ruler-left" aria-hidden="true">
          {RULER_LEFT.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>

        <form className="card auth-box auth-sheet" onSubmit={submit} noValidate>
          <span className="auth-tape">Acceso a tu mesa de trabajo</span>
          <h1>
            Iniciar <span className="hl-gold">sesión</span> para avanzar con{' '}
            <RotatingText
              texts={ROTATING_PHRASES}
              highlight
              highlightColor="var(--gold)"
              rotationInterval={2500}
            />
          </h1>
          <p className="muted">Entra a ver tus proyectos, archivos entregados y avisos.</p>

          <div className="field">
            <label htmlFor="email">Correo electrónico</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <div className="field">
            <label htmlFor="password">Contraseña</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>

          <button type="submit" className="btn-primary btn-block" disabled={busy}>
            {busy ? 'Entrando…' : 'Entrar'}
          </button>

          <div className="row between small" style={{ marginTop: '1rem' }}>
            <Link to="/forgot">¿Olvidaste tu contraseña?</Link>
            <Link to="/register">Crear cuenta</Link>
          </div>

          {DEMO.length > 0 && (
            <div className="demo-box">
              <p className="muted small" style={{ marginBottom: '0.5rem' }}>
                Cuentas de demostración (contraseña <code>Demo123!</code>):
              </p>
              <div className="row">
                {DEMO.map(([role, mail]) => (
                  <button
                    type="button"
                    key={mail}
                    className="btn-sm"
                    onClick={() => {
                      setEmail(mail);
                      setPassword('Demo123!');
                    }}
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
