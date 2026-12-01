// Contenedor de panel con borde limpio de 1px --line y variante anidada (inset).

export function Card({ variant = 'default', className = '', children, ...rest }) {
  const variantClass =
    variant === 'gold'
      ? 'card-gold'
      : variant === 'highlight'
      ? 'card card-highlight'
      : variant === 'inset'
      ? 'card-inset'
      : 'card';
  return (
    <div className={`${variantClass} ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}

export function CardInset({ className = '', children, ...rest }) {
  return (
    <div className={`card-inset ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}
