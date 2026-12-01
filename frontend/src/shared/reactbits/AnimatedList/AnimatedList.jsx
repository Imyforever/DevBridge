// Lista animada (AnimatedList) con lucide-react, tokens CSS y soporte para prefers-reduced-motion.
import { useEffect, useId, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import './AnimatedList.css';

export default function AnimatedList({
  items = [],
  onItemSelect,
  renderItem,
  initialSelectedIndex = -1,
  selectOnHover = true,
  enableArrowNavigation = true,
  displayScrollbar = true,
  frame = false,
  maxHeight = 420,
  className = '',
  itemClassName = '',
  style,
}) {
  const viewportRef = useRef(null);
  const [selected, setSelected] = useState(initialSelectedIndex);
  const baseId = useId();

  useEffect(() => {
    if (!enableArrowNavigation) return undefined;
    const viewport = viewportRef.current;
    if (!viewport) return undefined;

    const onKey = (e) => {
      if (!items.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelected((prev) => Math.min(items.length - 1, prev < 0 ? 0 : prev + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelected((prev) => Math.max(0, prev <= 0 ? 0 : prev - 1));
      } else if (e.key === 'Enter' && selected >= 0 && selected < items.length) {
        e.preventDefault();
        onItemSelect?.(items[selected], selected);
      }
    };

    viewport.addEventListener('keydown', onKey);
    return () => viewport.removeEventListener('keydown', onKey);
  }, [enableArrowNavigation, items, selected, onItemSelect]);

  return (
    <div
      className={`animated-list${frame ? ' animated-list--framed' : ''} ${className}`.trim()}
      style={style}
    >
      <div
        ref={viewportRef}
        className={`animated-list__viewport${displayScrollbar ? '' : ' animated-list__viewport--bare'}`}
        role="listbox"
        tabIndex={0}
        aria-label="Lista de elementos"
        aria-activedescendant={
          selected >= 0 && selected < items.length ? `${baseId}-${selected}` : undefined
        }
        style={{ maxHeight: typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight }}
      >
        <div className="animated-list__track">
          {items.map((item, index) => {
            const entry = item !== null && typeof item === 'object' ? item : { title: String(item) };
            const isSelected = index === selected;
            return (
              <div
                key={entry.id ?? index}
                id={`${baseId}-${index}`}
                className={`animated-list__item ${itemClassName}`.trim()}
                role="option"
                aria-selected={isSelected}
                data-selected={isSelected ? '' : undefined}
                style={{ '--al-delay': `${Math.min(index * 45, 280)}ms` }}
                onPointerEnter={selectOnHover ? () => setSelected(index) : undefined}
                onClick={() => {
                  setSelected(index);
                  onItemSelect?.(item, index);
                }}
              >
                {renderItem ? (
                  renderItem(item, index, isSelected)
                ) : (
                  <>
                    <span className="animated-list__lead">
                      {entry.icon ?? <Bell size={16} />}
                    </span>
                    <span className="animated-list__text">
                      <span className="animated-list__title">{entry.title}</span>
                      {entry.description && (
                        <span className="animated-list__description">{entry.description}</span>
                      )}
                    </span>
                    {entry.meta && <span className="animated-list__meta">{entry.meta}</span>}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
