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
  waiting = false,
  shaken = false,
  flashId = null,
  stolenGap = null,
  scoreSources,
  drawDrop,
}: {
  cards: CardRef[];
  selectedIds: string[];
  onToggle: (cardId: string) => void;
  onPreview?: (cardId: string) => void;
  suggestedIds?: string[];
  waiting?: boolean;
  shaken?: boolean;
  flashId?: string | null;
  stolenGap?: { id: number; card: CardRef; thiefName: string } | null;
  scoreSources?: ReadonlyMap<string, CardScoreSource>;
  drawDrop?: { over: boolean; canPlace: boolean; onClick: () => void };
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPoint = useRef<{ x: number; y: number } | null>(null);
  const suppressClickId = useRef<string | null>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  const [height, setHeight] = useState(128);
  const [cardWidth, setCardWidth] = useState(70);
  const [hoverPreview, setHoverPreview] = useState<{
    card: CardRef;
    left: number;
    bottom: number;
  } | null>(null);

  useLayoutEffect(() => {
    const hand = handRef.current;
    if (!hand) {
      return undefined;
    }
    const measure = () => {
      if (hand.offsetWidth > 0) {
        setWidth(hand.offsetWidth);
        setHeight(hand.offsetHeight);
        const fanCard = parseFloat(
          getComputedStyle(hand).getPropertyValue('--fan-card-w'),
        );
        if (Number.isFinite(fanCard) && fanCard > 0) {
          setCardWidth(fanCard);
        }
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(hand);
    return () => observer.disconnect();
  }, []);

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

  // 单行可见条宽低于 50px 时改两行；两行高度必须落在手牌槽内，否则保持单行
  const singleRowStep =
    (width - cardWidth - 20) / Math.max(1, cards.length - 1);
  const twoRowCardWidth = width >= 901 ? 52 : 48;
  const canTwoRows = 2 * twoRowCardWidth * 1.4 <= height;
  const rows =
    cards.length === 0 ? 1 : canTwoRows && singleRowStep < 50 ? 2 : 1;
  const columns = Math.max(1, Math.ceil(cards.length / rows));
  const orderedCards = sortHand(cards);

  return (
    <div
      ref={handRef}
      className={`gt-hand${cards.length === 0 ? ' gt-hand--empty' : ''}${waiting ? ' gt-hand--waiting' : ''}${shaken ? ' gt-hand--shake' : ''}`}
      data-rows={rows}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div
        className="gt-hand__inner"
        style={
          {
            '--hand-columns': columns,
            '--hand-intervals': Math.max(1, columns - 1),
          } as CSSProperties
        }
      >
        {cards.length === 0 && (
          <div className="gt-hand__empty-slots" role="status">
            {Array.from({ length: 5 }, (_, index) => (
              <span className="gt-hand__empty-card" key={index}>
                {index === 2 ? '手牌为空 · 先拿牌' : '空'}
              </span>
            ))}
          </div>
        )}
        {orderedCards.map((card, index) => {
          const scoreSource = scoreSources?.get(card.cardId);
          const scoreLabel = scoreSource
            ? `，+${scoreSource.points} 分，${describeCardScore(scoreSource).detail}`
            : '';
          return (
            <button
              key={card.cardId}
              type="button"
              data-card-id={card.cardId}
              style={{ '--i': index } as CSSProperties}
              className={`gt-hand__item${suggestedIds.includes(card.cardId) ? ' gt-hand__item--suggest' : ''}${flashId === card.cardId ? ' gt-hand__item--flash' : ''}${selectedIds.includes(card.cardId) ? ' gt-hand__item--selected' : ''}`}
              aria-pressed={selectedIds.includes(card.cardId)}
              aria-label={`${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}）${scoreLabel}，${waiting ? '点击或长按查看详情' : '点击选择，长按查看详情'}`}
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
              <CardView
                type={card.type}
                color={card.color}
                size="hand"
                compact
                rule="short"
                showHandName
                num=""
                scoreSource={scoreSource}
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
      {drawDrop && (
        <button
          type="button"
          className="gt-hand__draw-drop"
          data-over={drawDrop.over || undefined}
          disabled={!drawDrop.canPlace}
          aria-label="把选中的牌放入手牌"
          onClick={drawDrop.onClick}
        >
          {drawDrop.canPlace
            ? drawDrop.over
              ? '松手放入手牌'
              : '点这里放入手牌'
            : '先选一张牌'}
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
          <span className="gt-hand-gap__label">被 {stolenGap.thiefName} 拿走 · 手牌 -1</span>
        </div>
      )}
      {hoverPreview &&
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
              {waiting ? '长按看规则 · 等待对手' : '点击选择 · 长按看规则'}
            </span>
          </div>,
          document.body,
        )}
    </div>
  );
}
