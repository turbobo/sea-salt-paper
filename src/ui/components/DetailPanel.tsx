import type { ReactNode } from 'react';

export function DetailHeading({
  title,
  meta,
  hint,
  onClose,
}: {
  title: string;
  meta?: ReactNode;
  hint?: string;
  onClose: () => void;
}) {
  return (
    <header className="detail-heading">
      <div className="detail-heading__copy">
        <h3>{title}</h3>
        {meta && <span className="detail-heading__meta">{meta}</span>}
        {hint && <p className="sheet-hint">{hint}</p>}
      </div>
      <button
        type="button"
        className="sheet-close detail-heading__close"
        aria-label={`关闭${title}`}
        onClick={onClose}
      >
        ✕
      </button>
    </header>
  );
}