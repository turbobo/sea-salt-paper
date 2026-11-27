import { useRef } from 'react';
import { RulesContent } from './RulesContent';
import { UI } from '../i18n/strings.zh';
import { useModalFocus } from '../hooks/useModalFocus';
import type { GameRules } from '../../core/cards';

export function RulesSheet({
  rules,
  onClose,
}: {
  rules?: GameRules;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useModalFocus(panelRef, onClose, '.rules-sheet__close');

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
      <div ref={panelRef} className="rules-sheet__panel">
        <button
          type="button"
          className="rules-sheet__close"
          onClick={onClose}
          aria-label={UI.close}
        >
          ✕
        </button>
        <h2 className="rules-sheet__title">{UI.rules}</h2>
        <RulesContent rules={rules} />
      </div>
    </div>
  );
}
