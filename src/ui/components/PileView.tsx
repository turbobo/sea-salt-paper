import { useEffect, useRef } from 'react';
import { CardView } from './CardView';
import type { CardRef } from '../../core/cards';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';

const LONG_PRESS_MS = 380;
const MOVE_TOLERANCE_PX = 10;

export function PileView({
  card,
  label,
  shortLabel,
  tag,
  count,
  clickable = false,
  disabled = false,
  locked = false,
  highlight = false,
  scan = false,
  onClick,
  onPreview,
}: {
  card: CardRef | null;
  label: string;
  shortLabel?: string;
  tag?: string;
  count?: number;
  clickable?: boolean;
  disabled?: boolean;
  locked?: boolean;
  highlight?: boolean;
  scan?: boolean;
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
    ? `${label}，顶牌 ${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}）${count !== undefined ? `，堆内共 ${count} 张` : ''}${tag ? `，${tag}` : ''}${onPreview ? '，长按查看牌面' : ''}`
    : `${label}，空${tag ? `，${tag}` : ''}`;

  return (
    <button
      type="button"
      className={`gt-pile${clickable ? ' gt-pile--clickable' : ''}${locked ? ' gt-pile--locked' : ''}${highlight ? ' gt-pile--hint' : ''}${scan ? ' gt-pile--scan' : ''}`}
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
      {card ? (
        <CardView type={card.type} color={card.color} size="hand" compact rule="short" num="" />
      ) : (
        <span className="gt-pile__empty">空</span>
      )}
      {card && count !== undefined && count > 0 && (
        <span className="gt-pile__count" title={`堆内共 ${count} 张`}>
          {count}
        </span>
      )}
      <span className="gt-pile__cap">{shortLabel ?? label}</span>
      {card && (
        <span className="gt-pile__meta">
          {CARD_NAMES[card.type]} · {COLOR_NAMES[card.color]}
        </span>
      )}
    </button>
  );
}

export function DeckPile({
  count,
  tag,
  clickable = false,
  highlight = false,
  onClick,
}: {
  count: number;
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
      aria-label={`牌库，${count > 0 ? `还剩 ${count} 张` : '已空'}${tag ? `，${tag}` : ''}${clickable ? '，点击抽 2 选 1' : ''}`}
    >
      {tag && <span className="gt-pile__tag">{tag}</span>}
      {count > 0 ? (
        <span className="gt-deck__stack">
          <CardView type="crab" color="deepBlue" size="hand" compact back />
          <span className="gt-deck__count">{count}</span>
        </span>
      ) : (
        <span className="gt-pile__empty">空</span>
      )}
      <span className="gt-pile__cap">牌库</span>
    </button>
  );
}
