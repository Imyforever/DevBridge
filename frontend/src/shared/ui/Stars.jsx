// Calificación por estrellas (de lectura o interactiva por radio buttons).

export function Stars({ value, onChange, size = 20 }) {
  return (
    <span
      className="stars"
      role={onChange ? 'radiogroup' : 'img'}
      aria-label={`${value ?? 0} de 5 estrellas`}
    >
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            className={`star ${n <= value ? 'on' : ''}`}
            style={{ fontSize: size }}
            onClick={() => onChange(n)}
            aria-label={`${n} estrellas`}
          >
            ★
          </button>
        ) : (
          <span
            key={n}
            className={`star ${n <= Math.round(value ?? 0) ? 'on' : ''}`}
            style={{ fontSize: size }}
          >
            ★
          </span>
        )
      )}
    </span>
  );
}
