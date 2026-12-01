// Página principal pública (/): tapete de corte verde con regla, hoja de papel, nota adhesiva y secciones informativas.
import { Link } from 'react-router-dom';
import { adminApi } from '../../../services/adminApi.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { ROTATING_PHRASES, RULER_LEFT, RULER_TOP } from '../../../shared/lib/constants.js';
import RotatingText from '../../../shared/reactbits/RotatingText/RotatingText.jsx';
import { BridgeHeroSvg } from '../components/BridgeHeroSvg.jsx';
import { HowItWorksSection } from '../components/HowItWorksSection.jsx';
import { QuickEstimator } from '../components/QuickEstimator.jsx';
import '../landing.css';

export default function LandingPage() {
  const { data: stats } = useApi(adminApi.publicStatsPath());

  return (
    <div className="page stack" style={{ gap: '2.5rem' }}>
      <section className="cutting-mat" aria-label="Mesa de trabajo de DevBridge">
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

        <div className="mat-workspace">
          <div className="paper-sheet">
            <span className="paper-tape">Estudio de software en Mérida, Yucatán</span>
            <h1>
              Construimos{' '}
              <RotatingText
                texts={ROTATING_PHRASES}
                highlight
                highlightColor="var(--gold)"
                rotationInterval={2500}
              />{' '}
              con programadores de confianza
            </h1>
            <p>
              Cuéntanos qué necesitas. Ordenamos tu idea, te damos un precio claro, elegimos al
              programador indicado y revisamos que todo funcione antes de entregártelo.
            </p>
            <div className="row">
              <Link to="/register" className="btn btn-primary">
                Solicitar un proyecto
              </Link>
              <Link
                to="/register?role=DEVELOPER"
                className="btn"
                style={{ background: 'var(--paper)', color: 'var(--ink)' }}
              >
                Soy programador
              </Link>
            </div>
          </div>

          <BridgeHeroSvg stats={stats} />
        </div>
      </section>

      <HowItWorksSection />

      <div className="ruler-section">
        <QuickEstimator />
      </div>
    </div>
  );
}
