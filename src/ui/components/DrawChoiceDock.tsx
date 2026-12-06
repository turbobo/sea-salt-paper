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

export function DrawChoiceDock({
  choices,
  keptId,
  selectedId,
  arrivingIds,
  forcedPile,
  pending,
  onSelect,
  getTarget,
  onTargetChange,
  onDrop,
  onResetKeep,
}: {
  choices: readonly CardRef[];
  keptId: string | null;
  selectedId: string | null;
  arrivingIds: readonly string[];
  forcedPile: 0 | 1 | null;
  pending: boolean;
  onSelect: (cardId: string) => void;
  getTarget: (x: number, y: number) => DrawTarget | null;
  onTargetChange: (target: DrawTarget | null) => void;
  onDrop: (cardId: string, target: DrawTarget, origin: DOMRect) => void;
  onResetKeep: () => void;
}) {
  const dragRef = useRef<Drag | null>(null);
  const suppressClickRef = useRef<string | null>(null);
  const [ghost, setGhost] = useState<{ card: CardRef; rect: DOMRect } | null>(null);
  const [dismissedCue, setDismissedCue] = useState<'choose' | 'discard' | null>(null);
  const cueStage = keptId ? 'discard' : 'choose';
  const cueCard = !pending && arrivingIds.length === 0 && !ghost && dismissedCue !== cueStage
    ? choices.find((card) => card.cardId !== keptId)
    : undefined;
  const cueDirection = keptId ? (forcedPile === 0 ? 'upper-left' : 'upper-right') : 'down';

  const position = (drag: Drag, event: PointerEvent<HTMLButtonElement>) => new DOMRect(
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
    setDismissedCue(cueStage);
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
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) {
      return;
    }
    drag.moved = true;
    setGhost({ card: drag.card, rect: position(drag, event) });
    onTargetChange(getTarget(event.clientX, event.clientY));
  };

  const finish = (event: PointerEvent<HTMLButtonElement>, cancelled = false) => {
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

  const instruction = pending
    ? '正在放牌…'
    : keptId
      ? '已放入手牌，拖动剩下的一张到弃牌堆'
      : '拖一张牌到手牌或弃牌堆';
  return (
    <div className="gt-draw-tray" role="group" aria-label="牌库翻开的牌">
      <div className="gt-draw-tray__cards">
        {choices.map((card) => {
          if (card.cardId === keptId) {
            return null;
          }
          const arriving = arrivingIds.includes(card.cardId);
          const selected = card.cardId === selectedId;
          return (
            <button
              key={card.cardId}
              type="button"
              className="gt-draw-tray__card"
              data-draw-card={card.cardId}
              data-arriving={arriving || undefined}
              data-dragging={ghost?.card.cardId === card.cardId || undefined}
              data-drag-cue={card === cueCard ? cueDirection : undefined}
              aria-pressed={selected}
              disabled={arrivingIds.length > 0 || pending}
              aria-label={`${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}），可拖动，也可先点选再点目的地`}
              onPointerDown={(event) => startDrag(event, card)}
              onPointerMove={move}
              onPointerUp={(event) => finish(event)}
              onPointerCancel={(event) => finish(event, true)}
              onLostPointerCapture={(event) => finish(event, true)}
              onClick={(event) => {
                if (event.detail !== 0 && suppressClickRef.current === card.cardId) {
                  suppressClickRef.current = null;
                  return;
                }
                setDismissedCue(cueStage);
                onSelect(card.cardId);
              }}
            >
              <CardView type={card.type} color={card.color} size="hand" compact rule="short" showHandName num="" />
            </button>
          );
        })}
      </div>
      <div className="gt-draw-tray__hint">
        <span role="status">
          {instruction}
          {forcedPile !== null && !pending && `，先补空堆（${forcedPile === 0 ? '壹' : '贰'}）`}
        </span>
        {keptId && !pending && <button type="button" onClick={onResetKeep}>重选</button>}
      </div>
      {ghost && createPortal(
        <div
          className="gt-draw-ghost"
          style={{ left: ghost.rect.x, top: ghost.rect.y, '--w': `${ghost.rect.width}px` } as CSSProperties}
          aria-hidden="true"
        >
          <CardView type={ghost.card.type} color={ghost.card.color} size="hand" compact rule="short" showHandName num="" />
        </div>,
        document.body,
      )}
    </div>
  );
}
