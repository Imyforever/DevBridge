// Tarjeta de métrica con cifra animada mediante CountUp y fuente display tabular.
import CountUp from '../reactbits/CountUp/CountUp.jsx';
import { Icon } from './Icon.jsx';

function renderCount(value, prefix = '', suffix = '') {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return <CountUp to={value} prefix={prefix} suffix={suffix} separator="," />;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const moneyMatch = trimmed.match(/^(-?)\$\s*([\d,]+(?:\.\d+)?)$/);
    if (moneyMatch) {
      const num = Number(moneyMatch[2].replace(/,/g, ''));
      if (Number.isFinite(num)) {
        return <CountUp to={moneyMatch[1] ? -num : num} prefix="$" separator="," />;
      }
    }
    const plainNum = Number(trimmed.replace(/,/g, ''));
    if (trimmed !== '' && trimmed !== '—' && Number.isFinite(plainNum)) {
      return <CountUp to={plainNum} prefix={prefix} suffix={suffix} separator="," />;
    }
  }
  return value ?? '—';
}

export function Stat({ label, value, hint, icon, gold = false, prefix = '', suffix = '' }) {
  return (
    <div className="card stat-card">
      <div className="stat-header">
        <div className="stat-label">{label}</div>
        {icon && <Icon name={icon} size={18} className="muted" />}
      </div>
      <div className={`stat ${gold ? 'stat-gold' : ''}`.trim()}>
        {renderCount(value, prefix, suffix)}
      </div>
      {hint && <div className="muted small">{hint}</div>}
    </div>
  );
}
