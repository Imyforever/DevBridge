// Indicador visual de carga accesible.

export function Skeleton({ rows = 3, height = 18 }) {
  return (
    <div aria-busy="true" aria-label="Cargando">
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="skeleton"
          style={{ height, width: `${Math.max(40, 92 - i * 12)}%` }}
        />
      ))}
    </div>
  );
}
