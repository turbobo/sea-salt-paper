import { useEffect } from 'react';
import { RulesContent } from './RulesContent';
import { UI } from '../i18n/strings.zh';

export function RulesSheet({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="rules-sheet"
      role="dialog"
      aria-modal="true"
      aria-label={UI.rules}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="rules-sheet__panel">
        <button
          type="button"
          className="rules-sheet__close"
          onClick={onClose}
          aria-label={UI.close}
        >
          ✕
        </button>
        <h2 className="rules-sheet__title">{UI.rules}</h2>
        <RulesContent />
      </div>
    </div>
  );
}
