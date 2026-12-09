import { useRef } from 'react';
import { CardView } from './CardView';
import type { CardScoreSource } from '../../core/scoring';
import { describeCardScore } from '../card-score';
import { getCardDetail } from '../card-details';
import type { CardRef } from '../../core/cards';
import { UI } from '../i18n/strings.zh';
import { useModalFocus } from '../hooks/useModalFocus';

export function CardPreview({
  card,
  ownCards,
  scoreSource,
  onClose,
}: {
  card: CardRef;
  ownCards: readonly CardRef[];
  scoreSource?: CardScoreSource;
  onClose: () => void;
}) {
  const detail = getCardDetail(card, ownCards);
  const score = scoreSource ? describeCardScore(scoreSource) : null;
  const panelRef = useRef<HTMLDivElement>(null);
  useModalFocus(panelRef, onClose, '.gt-preview__close');

  return (
    <div
      className="table-sheet gt-preview"
      role="dialog"
      aria-modal="true"
      aria-label={`${detail.name}详情`}
      onPointerDown={onClose}
    >
      <div
        ref={panelRef}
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
        <div className="gt-preview__eyebrow">牌面详情</div>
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
        {score && scoreSource && (
          <p className="gt-preview__score">
            卡牌分 <b>+{scoreSource.points}</b> · {score.label} · {score.detail}
          </p>
        )}
        <p className="gt-preview__rule">{detail.rule}</p>
        <p className="gt-preview__hint">点按空白处或按 Esc 关闭</p>
      </div>
    </div>
  );
}
