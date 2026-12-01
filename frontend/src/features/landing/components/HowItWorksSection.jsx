// Secciones de hoja de papel en portada: qué es DevBridge, cómo funciona (5 pasos), quién participa y por qué es seguro.
import { PHASES } from '../../../shared/lib/constants.js';
import SpotlightCard from '../../../shared/reactbits/SpotlightCard/SpotlightCard.jsx';
import { Icon } from '../../../shared/ui/index.js';

const ROLES = [
  {
    icon: 'Briefcase',
    title: 'Cliente',
    desc: 'Envía su idea con presupuesto y fecha, consulta el avance en cualquier momento, platica en el chat, reporta problemas si algo falla, paga al recibir y califica el resultado.',
  },
  {
    icon: 'Code2',
    title: 'Programador',
    desc: 'Sube su currículum en PDF para ser aprobado por la agencia, elige proyectos disponibles que encajan con su experiencia, sube sus archivos entregados y recibe su pago puntual.',
  },
  {
    icon: 'ShieldCheck',
    title: 'Agencia',
    desc: 'Revisa cada solicitud, verifica a los programadores, recomienda al especialista ideal para cada proyecto, hace la revisión de calidad antes de entregar y acompaña todo el proceso.',
  },
];

const SAFETY = [
  {
    icon: 'UserCheck',
    title: 'Programadores verificados',
    desc: 'Revisamos la experiencia y el currículum en PDF de cada programador antes de darle acceso a los proyectos disponibles.',
  },
  {
    icon: 'CheckCircle2',
    title: 'Revisión de calidad antes de pagar',
    desc: 'Nuestro equipo prueba los archivos entregados para asegurar que todo funcione como pediste antes de cerrar el proyecto.',
  },
  {
    icon: 'Lock',
    title: 'Enlaces privados y cuentas protegidas',
    desc: 'Cada proyecto usa un enlace personal que solo abre en tu cuenta, con control de sesiones abiertas y registro de cada entrega.',
  },
];

export function HowItWorksSection() {
  return (
    <div className="stack" style={{ gap: '2rem' }}>
      <section className="card stack" aria-labelledby="que-es-heading">
        <span className="paper-tape" style={{ alignSelf: 'flex-start', marginBottom: 0 }}>
          Acompañamiento de principio a fin
        </span>
        <h2 id="que-es-heading" style={{ fontSize: 'var(--fs-25)', marginBottom: 0 }}>
          ¿Qué es <span className="hl-gold">DevBridge</span> Studios?
        </h2>
        <p className="muted" style={{ marginBottom: 0, maxWidth: '80ch' }}>
          Somos un estudio que conecta negocios con programadores de confianza bajo la supervisión
          de nuestra agencia. En lugar de dejarte solo buscando quién haga tu herramienta, nosotros
          ordenamos tu idea en lenguaje claro, sugerimos al programador ideal y verificamos la
          calidad antes de entregarte.
        </p>
      </section>

      <section className="ruler-section stack" aria-labelledby="como-funciona-heading">
        <div>
          <h2 id="como-funciona-heading" style={{ fontSize: 'var(--fs-25)' }}>
            Cómo <span className="hl-gold">funciona</span> paso a paso
          </h2>
          <p className="muted" style={{ margin: 0 }}>
            Cinco etapas claras para que siempre sepas en qué va tu proyecto y lo recibas sin
            sorpresas.
          </p>
        </div>

        <div className="how-steps-grid">
          {PHASES.map((phase) => (
            <SpotlightCard key={phase.key} spotlightColor="var(--mat-green)">
              <span className="how-step-num">{phase.step}</span>
              <h3 style={{ margin: 0 }}>{phase.name}</h3>
              <p className="muted small" style={{ margin: 0 }}>
                {phase.desc}
              </p>
            </SpotlightCard>
          ))}
        </div>
      </section>

      <section className="ruler-section stack" aria-labelledby="quienes-participan-heading">
        <div>
          <h2 id="quienes-participan-heading" style={{ fontSize: 'var(--fs-25)' }}>
            Quiénes <span className="hl-gold">participan</span>
          </h2>
          <p className="muted" style={{ margin: 0 }}>
            Tres partes trabajando en la misma mesa para que cada proyecto llegue a buen puerto.
          </p>
        </div>

        <div className="grid grid-3">
          {ROLES.map((r) => (
            <div key={r.title} className="card stack" style={{ gap: '0.5rem' }}>
              <div className="row">
                <span className="how-step-num">
                  <Icon name={r.icon} size={18} />
                </span>
                <h3 style={{ margin: 0 }}>{r.title}</h3>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                {r.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="ruler-section stack" aria-labelledby="seguridad-heading">
        <div>
          <h2 id="seguridad-heading" style={{ fontSize: 'var(--fs-25)' }}>
            Por qué es <span className="hl-gold">seguro</span>
          </h2>
          <p className="muted" style={{ margin: 0 }}>
            Cuidamos tu información, tus entregas y tu inversión en cada etapa del trabajo.
          </p>
        </div>

        <div className="grid grid-3">
          {SAFETY.map((item) => (
            <div key={item.title} className="card stack" style={{ gap: '0.5rem' }}>
              <div className="row">
                <span className="how-step-num">
                  <Icon name={item.icon} size={18} />
                </span>
                <h3 style={{ margin: 0 }}>{item.title}</h3>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
