import { RulesContent } from './RulesContent';
import { UI } from '../i18n/strings.zh';
import { ModalSurface } from './ModalSurface';
import type { GameRules } from '../../core/cards';

export function RulesSheet({
  rules,
  onClose,
}: {
  rules?: GameRules;
  onClose: () => void;
}) {
  return (
    <ModalSurface
      className="table-sheet rules-sheet"
      panelClassName="table-sheet__panel rules-sheet__panel"
      label={UI.rules}
      onClose={onClose}
      initialFocus=".rules-sheet__close"
    >
      <button type="button" className="rules-sheet__close" onClick={onClose} aria-label={UI.close}>✕</button>
      <h2 className="rules-sheet__title">{UI.rules}</h2>
      <RulesContent rules={rules} />
    </ModalSurface>
  );
}
