import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { CardView } from './CardView';
import type { CardRef } from '../../core/cards';
import { sortHand } from '../hand-order';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';
import type { CardScoreSource } from '../../core/scoring';
import { describeCardScore } from '../card-score';

const LONG_PRESS_MS = 380;
const MOVE_TOLERANCE_PX = 10;

export function HandFan({
  cards,
  selectedIds,
  onToggle,
  onPreview,
  suggestedIds = [],
  active = false,
  shaken = false,
  flashId = null,
  stolenGap = null,
  drawDrop,
  drawLocked = false,
  stagedId,
  landingIds = [],
  scoreSources,
}: {
  cards: CardRef[];
  selectedIds: string[];
  onToggle: (cardId: string) => void;
  onPreview?: (cardId: string) => void;
  suggestedIds?: string[];
  active?: boolean;
  shaken?: boolean;
  flashId?: string | null;
  stolenGap?: { id: number; card: CardRef; thiefName: string } | null;
  drawDrop?: { over: boolean; canPlace: boolean; onClick: () => void };
  drawLocked?: boolean;
  stagedId?: string;
  landingIds?: readonly string[];
  scoreSources?: ReadonlyMap<string, CardScoreSource>;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPoint = useRef<{ x: number; y: number } | null>(null);
  const suppressClickId = useRef<string | null>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  const cardsPerRow = Math.max(1, Math.floor(width / (width >= 620 ? 56 : 43)));
  const rows = Math.min(3, Math.max(1, Math.ceil(cards.length / cardsPerRow)));
  const columns = Math.max(1, Math.ceil(cards.length / rows));
  const focusedId = active && !drawLocked ? selectedIds[selectedIds.length - 1] : undefined;
  useLayoutEffect(() => {
    const hand = handRef.current;
    if (!hand) {
      return;
    }
    const measure = () => {
      if (hand.offsetWidth > 0) {
        setWidth(hand.offsetWidth);
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(hand);
    return () => observer.disconnect();
  }, []);
  const [hoverPreview, setHoverPreview] = useState<{
    card: CardRef;
    left: number;
    bottom: number;
  } | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    },
    [],
  );
  useEffect(() => {
    if (!drawLocked) {
      return;
    }
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    startPoint.current = null;
    setHoverPreview(null);
  }, [drawLocked]);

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

  const showHoverPreview = (card: CardRef, element: HTMLButtonElement) => {
    if (
      typeof window === 'undefined' ||
      window.innerHeight < 560 ||
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }
    const rect = element.getBoundingClientRect();
    const half = 96;
    const left = Math.min(
      window.innerWidth - half - 12,
      Math.max(half + 12, rect.left + rect.width / 2),
    );
    setHoverPreview({
      card,
      left,
      bottom: Math.max(8, window.innerHeight - rect.top + 10),
    });
  };

  return (
    <div
      ref={handRef}
      className={`gt-hand${cards.length === 0 ? ' gt-hand--empty' : ''}${active && !drawLocked ? ' gt-hand--action' : ' gt-hand--waiting'}${shaken ? ' gt-hand--shake' : ''}`}
      data-draw-target={drawDrop ? (drawDrop.over ? 'over' : 'ready') : undefined}
      data-draw-locked={drawLocked || undefined}
      data-rows={rows}
      role="group"
      aria-label="我的手牌"
      aria-disabled={drawLocked || undefined}
      onContextMenu={(event) => event.preventDefault()}
      onScroll={() => setHoverPreview(null)}
    >
      {drawLocked && (
        <div className="gt-hand__draw-lock">
          <span role="status">手牌暂不可操作</span>
        </div>
      )}
      <div
        className="gt-hand__inner"
        style={{ '--hand-columns': columns, '--hand-intervals': Math.max(1, columns - 1) } as CSSProperties}
      >
        {cards.length === 0 && (
          <span className="gt-hand__empty-message" role="status">手牌为空</span>
        )}
        {sortHand(cards).map((card) => {
          const scoreSource = scoreSources?.get(card.cardId);
          const label = `${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}）`;
          const scoreLabel = scoreSource ? `，+${scoreSource.points} 分，${describeCardScore(scoreSource).detail}` : '';
          const actionLabel = drawLocked ? '' : active ? '，点击选择，长按查看详情' : '，点击查看详情';
          return (
            <button
              key={card.cardId}
              type="button"
              disabled={drawLocked}
              data-card-id={card.cardId}
              data-arriving={landingIds.includes(card.cardId) || undefined}
              data-staged={card.cardId === stagedId || undefined}
              className={`gt-hand__item${focusedId === card.cardId ? ' gt-hand__item--focus' : ''}${suggestedIds.includes(card.cardId) ? ' gt-hand__item--suggest' : ''}${flashId === card.cardId ? ' gt-hand__item--flash' : ''}`}
              aria-pressed={active && !drawLocked ? selectedIds.includes(card.cardId) : undefined}
              aria-label={label + scoreLabel + actionLabel}
              onClick={() => handleClick(card.cardId)}
              onMouseEnter={(event) => showHoverPreview(card, event.currentTarget)}
              onMouseLeave={() => setHoverPreview(null)}
              onPointerDown={(event) => {
                setHoverPreview(null);
                handlePointerDown(card.cardId)(event);
              }}
              onPointerMove={handlePointerMove}
              onPointerUp={cancelTimer}
              onPointerCancel={cancelTimer}
              onPointerLeave={cancelTimer}
            >
              <CardView type={card.type} color={card.color} size="hand" compact rule="short" showHandName num="" scoreSource={scoreSource} />
              {selectedIds.includes(card.cardId) && (
                <span className="gt-hand__check" aria-hidden="true">✓</span>
              )}
            </button>
          );
        })}
      </div>
      {drawDrop && (
        <button
          type="button"
          className="gt-hand__draw-drop"
          disabled={!drawDrop.canPlace}
          onClick={drawDrop.onClick}
        >
          放入手牌
        </button>
      )}
      {stolenGap && (
        <div className="gt-hand-gap" key={stolenGap.id} aria-hidden="true">
          <span className="gt-hand-gap__slot" />
          <span className="gt-hand-gap__face">
            <CardView
              type={stolenGap.card.type}
              color={stolenGap.card.color}
              size="hand"
              compact
              rule="short"
              num=""
            />
          </span>
          <span className="gt-hand-gap__label">被 {stolenGap.thiefName} 拿走</span>
        </div>
      )}
      {!drawLocked && hoverPreview &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="gt-hand-hover"
            style={{ left: hoverPreview.left, bottom: hoverPreview.bottom }}
            aria-hidden="true"
          >
            <CardView
              type={hoverPreview.card.type}
              color={hoverPreview.card.color}
              size="lg"
              rule="short"
              num=""
            />
            <span className="gt-hand-hover__caption">
              {active ? '点击选择 · 长按看规则' : '点击查看详情'}
            </span>
          </div>,
          document.body,
        )}
    </div>
  );
}
