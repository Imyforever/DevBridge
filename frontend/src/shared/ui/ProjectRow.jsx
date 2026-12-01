// Fila de proyecto con enlace opaco (/proyecto/:ref), PhaseStepper compacto y cifras tabulares.
import { Link } from 'react-router-dom';
import { money, date } from '../lib/format.js';
import { PhaseBadge } from './Badge.jsx';
import { PhaseStepper } from './PhaseStepper.jsx';

export function ProjectRow({ p, extra, showBudget = true }) {
  const ref = p.ref || p.id;
  return (
    <tr>
      <td>
        <Link to={`/proyecto/${ref}`}>
          <strong>{p.title}</strong>
        </Link>
        <div className="muted small">
          {p.client?.company || p.client?.name} · entrega {date(p.deadline)}
        </div>
      </td>
      <td>
        <PhaseBadge phase={p.phase} />
        <PhaseStepper currentPhase={p.phase} compact />
      </td>
      {showBudget && <td className="tabular">{money(p.budget ?? p.netPay)}</td>}
      <td>{p.developer?.name ?? <span className="muted">Sin asignar</span>}</td>
      {extra !== undefined && <td className="td-actions tabular">{extra}</td>}
    </tr>
  );
}
