// Tarjeta con halo de luz interactivo (SpotlightCard) adaptada a tokens CSS y prefers-reduced-motion.
import { useEffect, useRef } from 'react';
import './SpotlightCard.css';

export default function SpotlightCard({
  children,
  className = '',
  style,
  spotlightColor = 'var(--mat-green)',
  intensity = 0.14,
  spotlightSize = 260,
  ...rest
}) {
  const rootRef = useRef(null);
  const lightRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    const light = lightRef.current;
    if (!root || !light) return undefined;

    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return undefined;

    const onMove = (e) => {
      const rect = root.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      light.style.background = `radial-gradient(circle ${spotlightSize}px at ${x.toFixed(0)}px ${y.toFixed(0)}px, color-mix(in srgb, ${spotlightColor} ${Math.round(intensity * 100)}%, transparent), transparent 80%)`;
      light.style.opacity = '1';
    };

    const onLeave = () => {
      light.style.opacity = '0';
    };

    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);
    return () => {
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
    };
  }, [spotlightColor, intensity, spotlightSize]);

  return (
    <div ref={rootRef} className={`spotlight-card ${className}`.trim()} style={style} {...rest}>
      <span ref={lightRef} className="spotlight-card__light" aria-hidden="true" />
      <div className="spotlight-card__content">{children}</div>
    </div>
  );
}
