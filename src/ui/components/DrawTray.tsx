import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { CARD_COLORS, type CardColor, type CardRef } from '../../core/cards';
import type { DrawChoiceHint } from '../draw-choice-hints';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';
import { CardView } from './CardView';

export type DrawTarget = 'hand' | 0 | 1;

type Drag = {
  card: CardRef;
  pointerId: number;
  origin: DOMRect;
  startX: number;
  startY: number;
  moved: boolean;
};

export function DrawTray({
  choices,
  keptId,
  selectedId,
  forcedPile,
  hints,
  currentPoints,
  colorCounts,
  declareThreshold,
  totalScore,
  targetScore,
  top,
  maxHeight,
  left,
  width,
  onSelect,
  onResetKeep,
  getTarget,
  onTargetChange,
  onDrop,
}: {
  choices: readonly CardRef[];
  keptId: string | null;
  selectedId: string | null;
  forcedPile: 0 | 1 | null;
  hints: ReadonlyMap<string, DrawChoiceHint>;
  currentPoints: number;
  colorCounts: Record<CardColor, number>;
  declareThreshold: number;
  totalScore: number;
  targetScore: number;
  top: number;
  maxHeight: number;
  left?: number;
  width?: number;
  onSelect: (cardId: string) => void;
  onResetKeep: () => void;
  getTarget: (x: number, y: number) => DrawTarget | null;
  onTargetChange: (target: DrawTarget | null) => void;
  onDrop: (cardId: string, target: DrawTarget, origin: DOMRect) => void;
}) {
  const dragRef = useRef<Drag | null>(null);
  const suppressClickRef = useRef<string | null>(null);
  const [ghost, setGhost] = useState<{ card: CardRef; rect: DOMRect } | null>(null);
  const kept = choices.find((card) => card.cardId === keptId) ?? null;
  const visible = kept
    ? choices.filter((card) => card.cardId !== kept.cardId)
    : choices;
  const focusCard =
    choices.find((card) => card.cardId === (selectedId ?? keptId)) ?? null;
  const focusHint = focusCard ? hints.get(focusCard.cardId) : undefined;
  const focusDelta = focusHint?.scoreDelta ?? 0;
  const previewPoints = currentPoints + focusDelta;
  const declareGap = declareThreshold - previewPoints;
  const candidateColors = new Set(choices.map((card) => card.color));
  const compact = maxHeight < 170;
  const compactCardWidth = compact
    ? Math.max(30, Math.min(60, Math.floor(maxHeight * 0.55)))
    : null;
  const instruction = kept
    ? '点剩下的一张，再点弃牌堆；也可以拖动'
    : forcedPile !== null
      ? `先补空堆（${forcedPile === 0 ? '壹' : '贰'}）：点一张，再点空堆`
      : '点一张，再点手牌或弃牌堆；也可以拖动';

  const position = (drag: Drag, event: PointerEvent<HTMLButtonElement>) =>
    new DOMRect(
      drag.origin.x + event.clientX - drag.startX,
      drag.origin.y + event.clientY - drag.startY,
      drag.origin.width,
      drag.origin.height,
    );

  const startDrag = (event: PointerEvent<HTMLButtonElement>, card: CardRef) => {
    if (event.button !== 0 || !event.isPrimary || dragRef.current) {
      return;
    }
    const face = event.currentTarget.querySelector('.card');
    if (!face) {
      return;
    }
    suppressClickRef.current = null;
    dragRef.current = {
      card,
      pointerId: event.pointerId,
      origin: face.getBoundingClientRect(),
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    if (
      !drag.moved &&
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6
    ) {
      return;
    }
    drag.moved = true;
    setGhost({ card: drag.card, rect: position(drag, event) });
    onTargetChange(getTarget(event.clientX, event.clientY));
  };

  const finish = (
    event: PointerEvent<HTMLButtonElement>,
    cancelled = false,
  ) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    dragRef.current = null;
    setGhost(null);
    onTargetChange(null);
    if (drag.moved) {
      suppressClickRef.current = drag.card.cardId;
      const target = cancelled ? null : getTarget(event.clientX, event.clientY);
      if (target !== null) {
        onDrop(drag.card.cardId, target, position(drag, event));
      }
    }
  };

  return createPortal(
    <div
      className="gt-draw-tray"
      data-compact={compact || undefined}
      style={{
        top,
        maxHeight,
        ...(compactCardWidth === null
          ? {}
          : { '--compact-card-w': `${compactCardWidth}px` }),
        ...(left === undefined
          ? {}
          : { left, width, transform: 'none' }),
      }}
      role="group"
      aria-label="抽牌托盘"
    >
      <div className="gt-draw-tray__head">
        <b>{kept ? '选择弃牌堆' : '选一张牌'}</b>
        <span>{instruction}</span>
        {kept && (
          <button type="button" className="gt-draw-tray__reset" onClick={onResetKeep}>
            重选
          </button>
        )}
      </div>
      <div className="gt-draw-tray__scoreline">
        <span>
          本轮 <b>{currentPoints}</b>
          {focusDelta > 0 && (
            <>
              →<b>{previewPoints}</b>
            </>
          )}
          /{declareThreshold}
        </span>
        <span className={declareGap <= 0 ? 'is-ready' : ''}>
          {focusDelta > 0
            ? declareGap > 0
              ? `保留后差 ${declareGap}`
              : '保留后可宣言'
            : declareGap > 0
              ? `宣言差 ${declareGap}`
              : '可宣言'}
        </span>
        <span>
          总分 {totalScore}/{targetScore}
        </span>
      </div>
      <div className="gt-draw-tray__cards">
        {visible.map((card) => {
          const selected = card.cardId === selectedId;
          const hint = hints.get(card.cardId);
          const badge = hint?.winNow
            ? '即胜'
            : hint?.canPair
              ? '可成对'
              : hint && hint.scoreDelta > 0
                ? `+${hint.scoreDelta}分`
                : null;
          const hintLabel = hint
            ? [
                hint.winNow ? '凑齐美人鱼即胜' : '',
                hint.canPair ? '可与手牌成对' : '',
                hint.scoreDelta > 0 ? `保留后本轮加 ${hint.scoreDelta} 分` : '',
              ]
                .filter(Boolean)
                .join('，')
            : '';
          return (
            <button
              key={card.cardId}
              type="button"
              className="gt-draw-tray__card"
              data-draw-card={card.cardId}
              data-dragging={ghost?.card.cardId === card.cardId || undefined}
              data-select-cue={!kept && !selected ? true : undefined}
              aria-pressed={selected}
              aria-label={`${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}）${hintLabel ? `，${hintLabel}` : ''}，点选后点目标，也可拖动`}
              onPointerDown={(event) => startDrag(event, card)}
              onPointerMove={move}
              onPointerUp={(event) => finish(event)}
              onPointerCancel={(event) => finish(event, true)}
              onLostPointerCapture={(event) => finish(event, true)}
              onClick={(event) => {
                if (
                  event.detail !== 0 &&
                  suppressClickRef.current === card.cardId
                ) {
                  suppressClickRef.current = null;
                  return;
                }
                onSelect(card.cardId);
              }}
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
              {badge && (
                <span
                  className={`gt-draw-tray__badge${hint?.winNow ? ' is-win' : hint?.canPair ? ' is-pair' : ''}`}
                  aria-hidden="true"
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="gt-draw-tray__colors" role="group" aria-label="颜色收集">
        {CARD_COLORS.map((color) => {
          const count = colorCounts[color];
          const candidate = candidateColors.has(color);
          const selected = focusCard?.color === color;
          return (
            <span
              key={color}
              className={`gt-draw-tray__color${candidate ? ' is-candidate' : ''}${selected ? ' is-selected' : ''}`}
              aria-label={`${COLOR_NAMES[color]} ${count} 张${candidate ? '，保留候选后 +1' : ''}`}
              title={`${COLOR_NAMES[color]} ${count} 张${candidate ? ' · +1' : ''}`}
            >
              <i style={{ background: `var(--gc-${color})` }} aria-hidden="true" />
              <b>{count}</b>
              {candidate && <em aria-hidden="true">+1</em>}
            </span>
          );
        })}
      </div>
      <div className="gt-draw-tray__foot">
        {kept && (
          <span className="gt-draw-tray__kept">
            已保留 · {CARD_NAMES[kept.type]}（{COLOR_NAMES[kept.color]}）
          </span>
        )}
        <span>
          {kept
            ? '点亮的弃牌堆可以直接点'
            : '手牌与弃牌堆会亮起，先点牌，再点目标'}
        </span>
      </div>
      {ghost &&
        createPortal(
          <div
            className="gt-draw-ghost"
            style={{
              left: ghost.rect.x,
              top: ghost.rect.y,
              '--w': `${ghost.rect.width}px`,
            } as CSSProperties}
            aria-hidden="true"
          >
            <CardView
              type={ghost.card.type}
              color={ghost.card.color}
              size="hand"
              compact
              rule="short"
              showHandName
              num=""
            />
          </div>,
          document.body,
        )}
    </div>,
    document.body,
  );
}