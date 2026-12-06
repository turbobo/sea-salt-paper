import { useEffect, useRef, type ReactNode } from 'react';
import { CardView } from './CardView';
import type { CardRef } from '../../core/cards';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';

const LONG_PRESS_MS = 380;
const MOVE_TOLERANCE_PX = 10;

function PileFace({ children, count }: { children: ReactNode; count: number }) {
  return (
    <div className="gt-pile__face">
      {children}
      <span className="gt-pile__count" aria-hidden="true">{count}</span>
    </div>
  );
}

export function PileView({
  card,
  label,
  tag,
  count,
  clickable = false,
  disabled = false,
  locked = false,
  highlight = false,
  scan = false,
  drawDrop,
  onClick,
  onPreview,
}: {
  card: CardRef | null;
  label: string;
  tag?: string;
  count: number;
  clickable?: boolean;
  disabled?: boolean;
  locked?: boolean;
  highlight?: boolean;
  scan?: boolean;
  drawDrop?: 'ready' | 'over';
  onClick?: () => void;
  onPreview?: () => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPoint = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  useEffect(
    () => () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  const cancelLongPress = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    startPoint.current = null;
  };

  const ariaLabel = card
    ? `${label}，共 ${count} 张，顶牌 ${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}）${tag ? `，${tag}` : ''}${onPreview ? '，长按查看牌面' : ''}`
    : `${label}，空堆，0 张${tag ? `，${tag}` : ''}`;

  return (
    <button
      type="button"
      className={`gt-pile${clickable ? ' gt-pile--clickable' : ''}${locked ? ' gt-pile--locked' : ''}${highlight ? ' gt-pile--hint' : ''}${scan ? ' gt-pile--scan' : ''}`}
      data-draw-target={drawDrop}
      disabled={disabled || !clickable}
      onClick={() => {
        if (suppressClick.current) {
          suppressClick.current = false;
          return;
        }
        onClick?.();
      }}
      onPointerDown={(event) => {
        if (!card || !onPreview || event.pointerType === 'mouse') {
          return;
        }
        suppressClick.current = false;
        cancelLongPress();
        startPoint.current = { x: event.clientX, y: event.clientY };
        timer.current = setTimeout(() => {
          timer.current = null;
          startPoint.current = null;
          suppressClick.current = true;
          onPreview();
        }, LONG_PRESS_MS);
      }}
      onPointerMove={(event) => {
        if (!startPoint.current) {
          return;
        }
        if (
          Math.hypot(event.clientX - startPoint.current.x, event.clientY - startPoint.current.y) >
          MOVE_TOLERANCE_PX
        ) {
          cancelLongPress();
        }
      }}
      onPointerUp={cancelLongPress}
      onPointerCancel={cancelLongPress}
      onPointerLeave={cancelLongPress}
      onContextMenu={(event) => event.preventDefault()}
      aria-label={ariaLabel}
    >
      {tag && <span className="gt-pile__tag">{tag}</span>}
      <PileFace count={count}>
        {card ? (
          <CardView type={card.type} color={card.color} size="hand" compact rule="short" num="" />
        ) : (
          <span className="gt-pile__empty">空</span>
        )}
      </PileFace>
      <span className="gt-pile__cap">{label}</span>
    </button>
  );
}

export function DeckPile({
  count,
  drawCount,
  tag,
  clickable = false,
  highlight = false,
  onClick,
}: {
  count: number;
  drawCount: number;
  tag?: string;
  clickable?: boolean;
  highlight?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className={`gt-pile gt-deck${clickable ? ' gt-pile--clickable' : ''}${highlight ? ' gt-pile--hint' : ''}`}
      disabled={!clickable}
      onClick={onClick}
      aria-label={`牌库，${count > 0 ? `还剩 ${count} 张` : '已空，0 张'}${clickable ? (drawCount === 1 ? '，点击抽一张' : '，点击抽两张，留一张') : ''}`}
    >
      {tag && <span className="gt-pile__tag">{tag}</span>}
      <PileFace count={count}>
        {count > 0 ? (
          <div className="gt-deck__stack">
            <CardView type="crab" color="deepBlue" size="hand" compact back />
          </div>
        ) : (
          <span className="gt-pile__empty">空</span>
        )}
      </PileFace>
      <span className="gt-pile__cap">牌库</span>
    </button>
  );
}
