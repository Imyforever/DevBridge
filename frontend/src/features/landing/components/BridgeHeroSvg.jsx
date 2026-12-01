// Nota adhesiva amarilla (con fuente Caveat) y hoja de papel blanca con cifras reales animadas (CountUp).
import CountUp from '../../../shared/reactbits/CountUp/CountUp.jsx';

export function BridgeHeroSvg({ stats }) {
  const developers = stats?.developers ?? 0;
  const delivered = stats?.delivered ?? 0;
  const skills = stats?.skills ?? 0;
  const openBounties = stats?.openBounties ?? 0;

  return (
    <div className="desk-cards" aria-label="Notas y resultados de la agencia">
      <aside className="sticky-note" aria-label="Lista de pendientes resueltos">
        <div className="sticky-note-title">Pendientes</div>
        <ul className="sticky-list">
          <li className="sticky-done">Buscar programador por mi cuenta</li>
          <li className="sticky-done">Explicar diez veces lo que necesito</li>
          <li className="sticky-done">Adivinar si el proyecto avanza</li>
          <li className="sticky-ready">Pedir mi proyecto en DevBridge ✓</li>
        </ul>
      </aside>

      <div className="stats-sheet" aria-label="Cifras reales de DevBridge">
        <div className="stats-sheet-head">Ficha de resultados en vivo</div>
        <div className="stats-sheet-grid">
          <div className="stats-sheet-box">
            <div className="small muted">Programadores</div>
            <div className="stats-sheet-num">
              <CountUp to={developers} separator="," />
            </div>
          </div>
          <div className="stats-sheet-box">
            <div className="small muted">Proyectos entregados</div>
            <div className="stats-sheet-num">
              <CountUp to={delivered} separator="," />
            </div>
          </div>
          <div className="stats-sheet-box">
            <div className="small muted">Especialidades</div>
            <div className="stats-sheet-num">
              <CountUp to={skills} separator="," />
            </div>
          </div>
          <div className="stats-sheet-box">
            <div className="small muted">Proyectos disponibles</div>
            <div className="stats-sheet-num">
              <CountUp to={openBounties} separator="," />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
