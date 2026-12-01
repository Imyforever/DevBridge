// Controles de formulario con etiqueta visible, texto de ayuda debajo y aviso de error limpio.
import { cleanErrorMessage } from '../lib/alerts.js';
import { Icon } from './Icon.jsx';

export function ErrorBox({ error }) {
  if (!error) return null;
  return (
    <div className="error row" role="alert">
      <Icon name="AlertCircle" size={18} />
      <span>{cleanErrorMessage(error)}</span>
    </div>
  );
}

export function Field({ id, label, hint, error, children }) {
  return (
    <div className="field">
      {label && (
        <div className="field-head">
          <label htmlFor={id} className="field-label" style={{ marginBottom: 0 }}>
            {label}
          </label>
          {error && (
            <span className="field-error" role="alert">
              {cleanErrorMessage(error)}
            </span>
          )}
        </div>
      )}
      <div style={{ marginTop: label ? '0.3rem' : 0 }}>{children}</div>
      {hint && <div className="field-hint">{hint}</div>}
      {!label && error && (
        <div className="field-error" role="alert">
          {cleanErrorMessage(error)}
        </div>
      )}
    </div>
  );
}

export function Input({ id, label, hint, error, ...rest }) {
  if (!label && !hint && !error) return <input id={id} {...rest} />;
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input id={id} aria-invalid={Boolean(error)} {...rest} />
    </Field>
  );
}

export function Select({ id, label, hint, error, children, ...rest }) {
  if (!label && !hint && !error) {
    return (
      <select id={id} {...rest}>
        {children}
      </select>
    );
  }
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <select id={id} aria-invalid={Boolean(error)} {...rest}>
        {children}
      </select>
    </Field>
  );
}

export function Textarea({ id, label, hint, error, ...rest }) {
  if (!label && !hint && !error) return <textarea id={id} {...rest} />;
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <textarea id={id} aria-invalid={Boolean(error)} {...rest} />
    </Field>
  );
}
