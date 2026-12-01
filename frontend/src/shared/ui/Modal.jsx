// Modal accesible con gestión de foco, cierre con Escape y clic en el fondo.
import { useEffect, useRef } from 'react';
import { Icon } from './Icon.jsx';

export function Modal({ title, onClose, children, size = 'md' }) {
  const ref = useRef(null);
  // onClose suele ser una función nueva en cada render: se guarda en un ref para que
  // el efecto de foco corra solo al abrir (si no, cada tecla movía el foco al botón Cerrar).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const prev = document.activeElement;
    const body = ref.current?.querySelector('.modal-body') ?? ref.current;
    body?.querySelector('input, textarea, select')?.focus();
    const onKey = (e) => e.key === 'Escape' && onCloseRef.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, []);

  const sizeClass = size === 'lg' ? 'modal-lg' : size === 'sm' ? 'modal-sm' : '';

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className={`modal ${sizeClass}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
      >
        <div className="row between" style={{ marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar">
            <Icon name="X" size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
