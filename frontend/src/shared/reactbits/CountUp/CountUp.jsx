// Contador numérico animado (CountUp) con formato tabular y soporte para prefers-reduced-motion.
import { animate, cubicBezier, useInView } from 'motion/react';
import { useCallback, useEffect, useRef } from 'react';

const EASINGS = {
  linear: (t) => t,
  easeOut: cubicBezier(0.33, 1, 0.68, 1),
  expo: (t) => (t >= 1 ? 1 : (1 - Math.pow(2, -10 * t)) / (1 - Math.pow(2, -10))),
};

function getDecimalPlaces(num) {
  const str = String(num ?? 0);
  if (str.includes('.')) {
    const decimals = str.split('.')[1];
    if (parseInt(decimals, 10) !== 0) return decimals.length;
  }
  return 0;
}

export default function CountUp({
  to = 0,
  from = 0,
  direction = 'up',
  delay = 0,
  duration = 1.1,
  className = '',
  style,
  startWhen = true,
  separator = ',',
  prefix = '',
  suffix = '',
  easing = 'easeOut',
  decimals,
  onStart,
  onEnd,
}) {
  const ref = useRef(null);
  const numTo = Number(to);
  const isValid = Number.isFinite(numTo);
  const safeTo = isValid ? numTo : 0;
  const safeFrom = Number.isFinite(Number(from)) ? Number(from) : 0;
  const startValue = direction === 'down' ? safeTo : safeFrom;
  const endValue = direction === 'down' ? safeFrom : safeTo;
  const isInView = useInView(ref, { once: true, margin: '0px' });
  const places = decimals ?? Math.max(getDecimalPlaces(safeFrom), getDecimalPlaces(safeTo));

  const formatValue = useCallback(
    (val) => {
      const fixed = Math.abs(val).toFixed(places);
      const [intPart, fracPart = ''] = fixed.split('.');
      const grouped = separator
        ? intPart.replace(/\B(?=(\d{3})+(?!\d))/g, separator)
        : intPart;
      const sign = val < 0 && Number(fixed) !== 0 ? '-' : '';
      return `${prefix}${sign}${grouped}${fracPart ? `.${fracPart}` : ''}${suffix}`;
    },
    [places, separator, prefix, suffix]
  );

  useEffect(() => {
    const node = ref.current;
    if (!node || !isValid || !isInView || !startWhen) return undefined;

    const easeFn = EASINGS[easing] || EASINGS.easeOut;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reduced || duration <= 0 || startValue === endValue) {
      node.textContent = formatValue(endValue);
      onEnd?.();
      return undefined;
    }

    onStart?.();
    const controls = animate(0, 1, {
      duration,
      delay,
      ease: 'linear',
      onUpdate: (t) => {
        const current = startValue + (endValue - startValue) * easeFn(t);
        if (ref.current) ref.current.textContent = formatValue(current);
      },
      onComplete: () => {
        if (ref.current) ref.current.textContent = formatValue(endValue);
        onEnd?.();
      },
    });

    return () => controls.stop();
  }, [isValid, isInView, startWhen, startValue, endValue, duration, delay, easing, formatValue, onStart, onEnd]);

  if (!isValid) {
    return (
      <span className={`tabular ${className}`.trim()} style={style}>
        {to ?? '—'}
      </span>
    );
  }

  return (
    <span
      ref={ref}
      className={`tabular ${className}`.trim()}
      style={{ fontFamily: 'var(--font-display)', fontVariantNumeric: 'tabular-nums', ...style }}
    >
      {formatValue(endValue)}
    </span>
  );
}
