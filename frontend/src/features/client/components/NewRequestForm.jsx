// Asistente paso a paso (Stepper) para crear una nueva solicitud de proyecto del cliente.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { projectsApi } from '../../../services/projectsApi.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { showError } from '../../../shared/lib/alerts.js';
import { money, date } from '../../../shared/lib/format.js';
import { PROJECT_CATEGORIES } from '../../../shared/lib/constants.js';
import { useAction } from '../../../shared/hooks/useAction.js';
import Stepper, { Step } from '../../../shared/reactbits/Stepper/Stepper.jsx';
import { SkillPicker } from '../../../shared/ui/index.js';

export function NewRequestForm({ onCreated }) {
  const { notify } = useAuth();
  const nav = useNavigate();
  const minDate = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const [step, setStep] = useState(1);
  const [f, setF] = useState({
    title: '',
    description: '',
    category: 'web',
    budget: 30000,
    deadline: minDate,
    skills: [],
  });
  const { busy, run } = useAction();

  function handleNext(e) {
    if (step === 1 && (f.title.trim().length < 3 || f.description.trim().length < 10)) {
      e.preventDefault();
      showError({
        code: 'VALIDATION',
        message: 'Escribe un título claro y describe qué necesitas (mínimo 10 caracteres).',
      });
      return;
    }
    if (step === 2 && (!f.budget || f.budget < 1000 || !f.deadline)) {
      e.preventDefault();
      showError({
        code: 'VALIDATION',
        message: 'Indica un presupuesto desde $1,000 MXN y una fecha de entrega válida.',
      });
      return;
    }
    if (step === 3) {
      e.preventDefault();
      run(async () => {
        const p = await projectsApi.create(f);
        notify('Solicitud enviada. Te avisaremos en cuanto la revisemos.', 'success');
        onCreated?.();
        nav(`/proyecto/${p.ref || p.id}`);
      });
    }
  }

  return (
    <Stepper
      step={step}
      onStepChange={setStep}
      linear
      backButtonText="Anterior"
      nextButtonText="Siguiente"
      completeButtonText={busy ? 'Enviando…' : 'Enviar solicitud'}
      nextButtonProps={{ disabled: busy, onClick: handleNext }}
    >
      <Step title="Tu idea">
        <h2>
          Cuéntanos qué <span className="hl-gold">necesitas</span>
        </h2>
        <p className="muted small">
          Explícalo con tus palabras; nuestro equipo ordena los detalles antes de publicarlo.
        </p>

        <div className="field">
          <label htmlFor="req-title">Nombre del proyecto</label>
          <input
            id="req-title"
            value={f.title}
            onChange={(e) => setF({ ...f, title: e.target.value })}
            required
            placeholder="Ej. Tienda en línea y cobros con tarjeta"
          />
        </div>

        <div className="field">
          <label htmlFor="req-cat">Tipo de proyecto</label>
          <select
            id="req-cat"
            value={f.category}
            onChange={(e) => setF({ ...f, category: e.target.value })}
          >
            {PROJECT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="req-desc">¿Cómo ayudará a tu negocio?</label>
          <textarea
            id="req-desc"
            value={f.description}
            onChange={(e) => setF({ ...f, description: e.target.value })}
            required
            placeholder="Describe quiénes lo usarán y qué funciones principales necesitas…"
          />
        </div>
      </Step>

      <Step title="Presupuesto y fecha">
        <h2>Inversión y tiempo</h2>
        <p className="muted small">
          Define tu presupuesto en pesos mexicanos y para cuándo te gustaría recibirlo.
        </p>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="req-budget">Presupuesto (MXN)</label>
            <input
              id="req-budget"
              type="number"
              min="1000"
              value={f.budget}
              onChange={(e) => setF({ ...f, budget: Number(e.target.value) })}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="req-deadline">Fecha esperada de entrega</label>
            <input
              id="req-deadline"
              type="date"
              min={minDate}
              value={f.deadline}
              onChange={(e) => setF({ ...f, deadline: e.target.value })}
              required
            />
          </div>
        </div>
      </Step>

      <Step title="Revisión y envío">
        <h2>Revisa y envía tu solicitud</h2>
        <div className="request-summary small">
          <div>
            <strong>{f.title || 'Sin título'}</strong>
          </div>
          <div className="muted">
            Presupuesto: <strong className="tabular">{money(f.budget)}</strong> · Entrega:{' '}
            <strong className="tabular">{date(f.deadline)}</strong>
          </div>
        </div>

        <div className="field" style={{ marginBottom: 0 }}>
          <label>Herramientas sugeridas (opcional, nosotros te ayudamos a elegirlas)</label>
          <SkillPicker value={f.skills} onChange={(skills) => setF({ ...f, skills })} />
        </div>
      </Step>
    </Stepper>
  );
}
