// Botón reutilizable con soporte de variantes, tamaños, iconos y estado de carga.
import { Icon } from './Icon.jsx';

const VARIANT_CLASS = {
  default: '',
  primary: 'btn-primary',
  gold: 'btn-primary',
  success: 'btn-success',
  danger: 'btn-danger',
  'danger-solid': 'btn-danger-solid',
  link: 'btn-link',
  icon: 'btn-icon',
};

export function Button({
  variant = 'default',
  size = 'md',
  block = false,
  loading = false,
  loadingText,
  icon,
  className = '',
  disabled,
  type = 'button',
  children,
  ...rest
}) {
  const classes = [
    'btn',
    VARIANT_CLASS[variant] ?? '',
    size === 'sm' ? 'btn-sm' : '',
    block ? 'btn-block' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} disabled={disabled || loading} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 15 : 18} />}
      {loading && loadingText ? loadingText : children}
    </button>
  );
}
