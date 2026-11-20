import { useEffect, useRef } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { CardView } from './CardView';
import type { CardRef } from '../../core/cards';
import { groupHand } from '../hand-order';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';

const LONG_PRESS_MS = 380;
const MOVE_TOLERANCE_PX = 10;

export function HandFan({
  cards,
  selectedIds,
  onToggle,
  onPreview,
  suggestedIds = [],
  waiting = false,
  shaken = false,
  flashId = null,
}: {
  cards: CardRef[];
  selectedIds: string[];
  onToggle: (cardId: string) => void;
  onPreview?: (cardId: string) => void;
  suggestedIds?: string[];
  waiting?: boolean;
  shaken?: boolean;
  flashId?: string | null;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPoint = useRef<{ x: number; y: number } | null>(null);
  const suppressClickId = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  const cancelTimer = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    startPoint.current = null;
  };

  const handlePointerDown =
    (cardId: string) => (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === 'mouse' && event.button !== 0) {
        return;
      }
      suppressClickId.current = null;
      cancelTimer();
      startPoint.current = { x: event.clientX, y: event.clientY };
      timer.current = setTimeout(() => {
        timer.current = null;
        startPoint.current = null;
        suppressClickId.current = cardId;
        onPreview?.(cardId);
      }, LONG_PRESS_MS);
    };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!startPoint.current) {
      return;
    }
    const distance = Math.hypot(
      event.clientX - startPoint.current.x,
      event.clientY - startPoint.current.y,
    );
    if (distance > MOVE_TOLERANCE_PX) {
      cancelTimer();
    }
  };

  const handleClick = (cardId: string) => {
    if (suppressClickId.current === cardId) {
      suppressClickId.current = null;
      return;
    }
    onToggle(cardId);
  };

  let cardIndex = 0;

  return (
    <div
      className={`gt-hand${cards.length === 0 ? ' gt-hand--empty' : ''}${waiting ? ' gt-hand--waiting' : ''}${shaken ? ' gt-hand--shake' : ''}`}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="gt-hand__inner">
        {cards.length === 0 && (
          <div className="gt-hand__empty-slots" role="status">
            {Array.from({ length: 5 }, (_, index) => (
              <span className="gt-hand__empty-card" key={index}>
                {index === 2 ? '手牌为空 · 先拿牌' : '空'}
              </span>
            ))}
          </div>
        )}
        {groupHand(cards).map((group, groupIndex) => (
          <div className="gt-hand__group" key={`${group[0]?.type ?? 'empty'}-${groupIndex}`}>
            {group.map((card) => {
              const index = cardIndex;
              cardIndex += 1;
              return (
              <button
                key={card.cardId}
                type="button"
                data-card-id={card.cardId}
                style={{ '--i': index } as CSSProperties}
                className={`gt-hand__item${suggestedIds.includes(card.cardId) ? ' gt-hand__item--suggest' : ''}${flashId === card.cardId ? ' gt-hand__item--flash' : ''}`}
                aria-pressed={selectedIds.includes(card.cardId)}
                aria-label={`${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}），${waiting ? '点击或长按查看详情' : '点击选择，长按查看详情'}`}
                onClick={() => handleClick(card.cardId)}
                onPointerDown={handlePointerDown(card.cardId)}
                onPointerMove={handlePointerMove}
                onPointerUp={cancelTimer}
                onPointerCancel={cancelTimer}
                onPointerLeave={cancelTimer}
              >
                <CardView
                  type={card.type}
                  color={card.color}
                  size="hand"
                  compact
                  rule="short"
                  showHandName
                  num=""
                />
                {selectedIds.includes(card.cardId) && (
                  <span className="gt-hand__check" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
