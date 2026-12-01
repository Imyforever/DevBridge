// Asistente por pasos (Stepper) con iconos de lucide-react, tokens CSS y soporte para prefers-reduced-motion.
import { Children, isValidElement, useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import './Stepper.css';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function Step({ children }) {
  return <div className="stepper__step">{children}</div>;
}

export default function Stepper({
  children,
  step,
  initialStep = 1,
  onStepChange = () => {},
  onFinalStepCompleted = () => {},
  linear = false,
  disableStepIndicators = false,
  showFooter = true,
  backButtonText = 'Anterior',
  nextButtonText = 'Siguiente',
  completeButtonText = 'Finalizar',
  backButtonProps = {},
  nextButtonProps = {},
  completedContent,
  frame = true,
  className = '',
  contentClassName = '',
  footerClassName = '',
  style,
  ...rest
}) {
  const steps = Children.toArray(children).filter(isValidElement);
  const total = steps.length;
  const controlled = typeof step === 'number';
  const [internal, setInternal] = useState(initialStep);
  const current = clamp(Math.round(controlled ? step : internal), 1, total + 1);
  const completed = current > total;
  const [reached, setReached] = useState(current);
  if (current > reached) setReached(current);

  const go = (target) => {
    const next = clamp(target, 1, total + 1);
    if (next === current) return;
    if (!controlled) setInternal(next);
    if (next > total) onFinalStepCompleted();
    else onStepChange(next);
  };

  const reachable = (number) =>
    !disableStepIndicators && number !== current && (!linear || number <= Math.min(reached, total));

  const isLast = current === total;
  const nextLabel = isLast ? completeButtonText : nextButtonText;
  const { className: backClass = '', onClick: onBackClick, ...backRest } = backButtonProps;
  const { className: nextClass = '', onClick: onNextClick, ...nextRest } = nextButtonProps;

  return (
    <div
      {...rest}
      className={`stepper${frame ? ' stepper--framed' : ''} ${className}`.trim()}
      data-completed={completed ? '' : undefined}
      style={style}
    >
      <div className="stepper__header">
        <div className="stepper__track" role="tablist" aria-label="Pasos del formulario">
          {steps.map((entry, index) => {
            const number = index + 1;
            const status =
              completed || number < current
                ? 'complete'
                : number === current
                ? 'active'
                : 'upcoming';
            const title = entry.props.title;
            return (
              <button
                key={number}
                type="button"
                role="tab"
                aria-selected={number === current}
                className="stepper__segment"
                data-status={status}
                aria-label={typeof title === 'string' ? `Paso ${number}: ${title}` : `Paso ${number}`}
                aria-current={number === current ? 'step' : undefined}
                disabled={!reachable(number)}
                onClick={() => go(number)}
              >
                <span className="stepper__badge" data-status={status}>
                  {status === 'complete' ? <Check size={14} strokeWidth={2.6} /> : number}
                </span>
                {title && (
                  <span className="stepper__title" data-status={status}>
                    {title}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="stepper__body">
        <div className={`stepper__viewport ${contentClassName}`.trim()} aria-live="polite">
          <div className="stepper__pane">
            {current > total ? completedContent ?? null : steps[current - 1]}
          </div>
        </div>

        {showFooter && !completed && (
          <div className={`stepper__footer ${footerClassName}`.trim()}>
            <button
              type="button"
              {...backRest}
              className={`btn stepper__button--back ${backClass}`.trim()}
              data-hidden={current <= 1 ? '' : undefined}
              disabled={current <= 1 || backRest.disabled}
              onClick={(event) => {
                onBackClick?.(event);
                if (!event.defaultPrevented) go(current - 1);
              }}
            >
              <ArrowLeft size={16} />
              <span>{backButtonText}</span>
            </button>

            <button
              type="button"
              {...nextRest}
              className={`btn btn-primary stepper__button--next ${nextClass}`.trim()}
              onClick={(event) => {
                onNextClick?.(event);
                if (!event.defaultPrevented) go(current + 1);
              }}
            >
              <span>{nextLabel}</span>
              {isLast ? <Check size={16} /> : <ArrowRight size={16} />}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
