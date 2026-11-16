import { useEffect } from 'react';
import { CardView } from './CardView';
import { getCardDetail } from '../card-details';
import type { CardRef } from '../../core/cards';
import { UI } from '../i18n/strings.zh';

export function CardPreview({
  card,
  ownCards,
  onClose,
}: {
  card: CardRef;
  ownCards: readonly CardRef[];
  onClose: () => void;
}) {
  const detail = getCardDetail(card, ownCards);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="table-sheet gt-preview"
      role="dialog"
      aria-modal="true"
      aria-label={`${detail.name}详情`}
      onPointerDown={onClose}
    >
      <div
        className="table-sheet__panel gt-preview__panel"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="gt-preview__close"
          aria-label={UI.close}
          onClick={onClose}
        >
          ✕
        </button>
        <div className="gt-preview__eyebrow">手牌详情</div>
        <CardView
          type={card.type}
          color={card.color}
          size="hand"
          num=""
          className="gt-preview__card"
        />
        <div className="gt-preview__caption">
          {detail.name} · {detail.colorName}
        </div>
        <p className="gt-preview__rule">{detail.rule}</p>
        <p className="gt-preview__hint">点按空白处或按 Esc 关闭</p>
      </div>
    </div>
  );
}
