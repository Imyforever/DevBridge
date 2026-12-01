// Página de registro (/register) sobre tapete de corte verde con regla, hoja de papel, RotatingText y Stepper.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext.jsx';
import { showError } from '../../../shared/lib/alerts.js';
import { useAction } from '../../../shared/hooks/useAction.js';
import { ROTATING_PHRASES, RULER_LEFT, RULER_TOP } from '../../../shared/lib/constants.js';
import RotatingText from '../../../shared/reactbits/RotatingText/RotatingText.jsx';
import Stepper, { Step } from '../../../shared/reactbits/Stepper/Stepper.jsx';
import { PasswordField, passwordStrength } from '../components/PasswordField.jsx';
import '../auth.css';

export default function RegisterPage() {
  const { register } = useAuth();
  const [params] = useSearchParams();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: params.get('role') === 'DEVELOPER' ? 'DEVELOPER' : 'CLIENT',
    company: '',
    bio: '',
    terms: false,
  });
  const { busy, run } = useAction();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const strong = passwordStrength(form.password).valid;
  const canAdvanceStep1 = form.name.trim().length >= 2 && /\S+@\S+\.\S+/.test(form.email);

  function handleNext(e) {
    if (step === 1 && !canAdvanceStep1) {
      e.preventDefault();
      showError({
        code: 'VALIDATION',
        message: 'Escribe tu nombre completo y un correo electrónico válido para continuar.',
      });
      return;
    }
    if (step === 2) {
      e.preventDefault();
      if (!strong || !form.terms) {
        showError({
          code: 'VALIDATION',
          message: 'Crea una contraseña segura y acepta el uso de tus datos para terminar.',
        });
        return;
      }
      const { terms, ...body } = form;
      if (!body.company) delete body.company;
      if (!body.bio) delete body.bio;
      run(() => register(body));
    }
  }

  return (
    <div className="page">
      <section className="auth-mat" aria-label="Mesa de trabajo de registro">
        <div className="mat-ruler-top" aria-hidden="true">
          {RULER_TOP.map((n) => <span key={n}>{n}</span>)}
        </div>
        <div className="mat-ruler-left" aria-hidden="true">
          {RULER_LEFT.map((n) => <span key={n}>{n}</span>)}
        </div>

        <div className="card auth-box auth-sheet">
          <span className="auth-tape">Nueva cuenta en DevBridge</span>
          <h1>
            Crear <span className="hl-gold">cuenta</span> para construir{' '}
            <RotatingText texts={ROTATING_PHRASES} highlight highlightColor="var(--gold)" rotationInterval={2500} />
          </h1>
          <p className="muted small" style={{ marginBottom: '1rem' }}>
            Elige cómo usarás DevBridge y escribe tus datos básicos.
          </p>

          <Stepper
            step={step}
            onStepChange={setStep}
            linear
            frame={false}
            backButtonText="Anterior"
            nextButtonText="Siguiente"
            completeButtonText={busy ? 'Creando…' : 'Crear cuenta'}
            nextButtonProps={{ disabled: busy, onClick: handleNext }}
          >
            <Step title="Tus datos">
              <div className="segmented" role="radiogroup" aria-label="Tipo de cuenta">
                <button
                  type="button"
                  role="radio"
                  aria-checked={form.role === 'CLIENT'}
                  className={form.role === 'CLIENT' ? 'active' : ''}
                  onClick={() => setForm({ ...form, role: 'CLIENT' })}
                >
                  Necesito un proyecto
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={form.role === 'DEVELOPER'}
                  className={form.role === 'DEVELOPER' ? 'active' : ''}
                  onClick={() => setForm({ ...form, role: 'DEVELOPER' })}
                >
                  Soy programador
                </button>
              </div>

              <div className="field">
                <label htmlFor="name">Nombre completo</label>
                <input id="name" value={form.name} onChange={set('name')} required minLength={2} maxLength={80} autoComplete="name" />
              </div>

              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="remail">Correo electrónico</label>
                <input id="remail" type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
              </div>
            </Step>

            <Step title="Seguridad y perfil">
              <h2 style={{ marginBottom: '0.5rem' }}>Protege tu cuenta</h2>
              <PasswordField value={form.password} onChange={(v) => setForm({ ...form, password: v })} />

              {form.role === 'CLIENT' ? (
                <div className="field">
                  <label htmlFor="company">Nombre de tu negocio o empresa (opcional)</label>
                  <input id="company" value={form.company} onChange={set('company')} maxLength={80} autoComplete="organization" />
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="bio">Sobre ti (opcional)</label>
                  <input id="bio" value={form.bio} onChange={set('bio')} maxLength={300} placeholder="Ej. Desarrollo sistemas web y bases de datos" />
                  <div className="field-hint">
                    Al entrar podrás subir tu CV en PDF para que nuestro equipo apruebe tu cuenta.
                  </div>
                </div>
              )}

              <label className="check">
                <input type="checkbox" checked={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.checked })} />
                <span>Acepto el uso de mis datos para operar mi cuenta en la plataforma.</span>
              </label>
            </Step>
          </Stepper>

          <p className="small" style={{ marginTop: '1rem', marginBottom: 0, textAlign: 'center' }}>
            ¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
