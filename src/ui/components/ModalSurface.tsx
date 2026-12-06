import { useRef, type ReactNode } from 'react';
import { useModalFocus } from '../hooks/useModalFocus';

export function ModalSurface({ children, label, onClose, initialFocus, className = 'table-sheet', panelClassName = 'table-sheet__panel' }: {
  children: ReactNode;
  label?: string;
  onClose?: () => void;
  initialFocus?: string;
  className?: string;
  panelClassName?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useModalFocus(panel, onClose, initialFocus);

  return (
    <div
      className={className}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={onClose ? (event) => {
        if (event.target === event.currentTarget) onClose();
      } : undefined}
    >
      <div ref={panel} className={panelClassName}>{children}</div>
    </div>
  );
}

export function ConfirmDialog({ title, description, confirmLabel, onConfirm, onClose }: {
  title: string;
  description?: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <ModalSurface label={title} onClose={onClose} initialFocus=".confirm-cancel" panelClassName="table-sheet__panel screen-confirm">
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      <div className="screen-actions">
        <button type="button" className="paper-btn paper-btn--ghost confirm-cancel" onClick={onClose}>取消</button>
        <button type="button" className="paper-btn" onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </ModalSurface>
  );
}
