import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { CardRef } from '../../core/cards';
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
  const instruction = kept
    ? '已保留一张，把剩下的一张拖到弃牌堆'
    : forcedPile !== null
      ? `先补空堆（${forcedPile === 0 ? '壹' : '贰'}），拖一张牌到弃牌堆`
      : '拖一张牌到手牌或弃牌堆；也可点选，再点目标';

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
      style={{
        top,
        maxHeight,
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
      </div>
      <div className="gt-draw-tray__cards">
        {visible.map((card) => {
          const selected = card.cardId === selectedId;
          return (
            <button
              key={card.cardId}
              type="button"
              className="gt-draw-tray__card"
              data-draw-card={card.cardId}
              data-dragging={ghost?.card.cardId === card.cardId || undefined}
              data-drag-cue={!kept && !selected ? 'down' : undefined}
              aria-pressed={selected}
              aria-label={`${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}），可拖动，也可先点选再点目标`}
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
            </button>
          );
        })}
      </div>
      <div className="gt-draw-tray__foot">
        {kept && (
          <span className="gt-draw-tray__kept">
            已保留 · {CARD_NAMES[kept.type]}（{COLOR_NAMES[kept.color]}）
            <button type="button" onClick={onResetKeep}>
              重选
            </button>
          </span>
        )}
        <span>
          {kept
            ? '点亮的弃牌堆可以直接点'
            : '手牌与弃牌堆会亮起，拖到目标即可'}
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