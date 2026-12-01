// Barra de pestañas declarativa (OCP) con soporte de iconos Lucide y navegación por teclado.
import { useRef } from 'react';
import { Icon } from './Icon.jsx';

export function Tabs({ items, active, onChange, ariaLabel = 'Secciones' }) {
  const listRef = useRef(null);

  function handleKeyDown(e, index) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const buttons = listRef.current?.querySelectorAll('[role="tab"]');
    if (!buttons?.length) return;
    const nextIndex =
      e.key === 'ArrowRight'
        ? (index + 1) % buttons.length
        : (index - 1 + buttons.length) % buttons.length;
    const nextItem = items[nextIndex];
    const nextKey = Array.isArray(nextItem) ? nextItem[0] : nextItem.key;
    onChange(nextKey);
    buttons[nextIndex].focus();
  }

  return (
    <div ref={listRef} className="tabs" role="tablist" aria-label={ariaLabel}>
      {items.map((item, idx) => {
        const key = Array.isArray(item) ? item[0] : item.key;
        const label = Array.isArray(item) ? item[1] : item.label;
        const icon = Array.isArray(item) ? undefined : item.icon;
        const isActive = active === key;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            className={isActive ? 'active' : ''}
            onClick={() => onChange(key)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            {icon && <Icon name={icon} size={16} />}
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
