// Indicador visual de progreso por las 5 fases de un proyecto (completo y compacto).
import { PHASES, PHASE_MAP } from '../lib/constants.js';
import { Icon } from './Icon.jsx';

export function PhaseStepper({ currentPhase, compact = false }) {
  const key = typeof currentPhase === 'string' ? currentPhase : currentPhase?.key;
  const currentStep = PHASE_MAP[key]?.step ?? 1;
  const isCanceled = key === 'CANCELADO';

  if (compact) {
    return (
      <div
        className="phase-stepper-compact"
        aria-label={`Fase actual: ${PHASE_MAP[key]?.name ?? key}`}
      >
        {PHASES.map((p) => {
          const status = isCanceled
            ? ''
            : p.step < currentStep
            ? 'done'
            : p.step === currentStep
            ? 'current'
            : '';
          return (
            <span
              key={p.key}
              className={`phase-bar-seg ${status}`.trim()}
              title={`${p.step}. ${p.name}`}
            />
          );
        })}
      </div>
    );
  }

  return (
    <ol className="phase-stepper" aria-label="Fases del proyecto">
      {PHASES.map((p) => {
        const isDone = !isCanceled && p.step < currentStep;
        const isCurrent = !isCanceled && p.step === currentStep;
        return (
          <li
            key={p.key}
            className={`phase-step ${isDone ? 'done' : isCurrent ? 'current' : ''}`.trim()}
            aria-current={isCurrent ? 'step' : undefined}
          >
            <div className="row between">
              <span className="phase-step-num">Paso {p.step}</span>
              {isDone && <Icon name="CheckCircle2" size={16} />}
            </div>
            <div>{p.name}</div>
          </li>
        );
      })}
    </ol>
  );
}
