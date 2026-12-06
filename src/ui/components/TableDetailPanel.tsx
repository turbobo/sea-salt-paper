import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useModalFocus } from '../hooks/useModalFocus';

export function TableDetailPanel({
  anchor,
  title,
  onClose,
  children,
}: {
  anchor: HTMLButtonElement;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useModalFocus(panelRef, onClose, '.gt-detail-panel__close');

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const position = () => {
      const inset = 12;
      const gap = 8;
      const rect = anchor.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      const panelWidth = panel.offsetWidth;
      const panelHeight = panel.offsetHeight;
      const left = rect.right - panelWidth;
      const below = viewportHeight - rect.bottom - gap - inset;
      const above = rect.top - gap - inset;
      const openBelow = below >= panelHeight || below >= above;
      const top = openBelow ? rect.bottom + gap : rect.top - gap - panelHeight;
      panel.style.left = `${Math.max(inset, Math.min(left, viewportWidth - panelWidth - inset))}px`;
      panel.style.top = `${Math.max(inset, Math.min(top, viewportHeight - panelHeight - inset))}px`;
    };

    position();
    const observer = new ResizeObserver(position);
    observer.observe(panel);
    observer.observe(anchor);
    window.addEventListener('resize', position);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
    };
  }, [anchor]);

  return (
    <div
      className="gt-detail-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="gt-detail-panel"
        role="dialog"
        aria-label={title}
        aria-modal="true"
      >
        <header className="gt-detail-panel__heading">
          <h3>{title}</h3>
          <button type="button" className="gt-detail-panel__close" aria-label={`关闭${title}`} onClick={onClose}>
            ×
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
