import { CardView } from './CardView';
import type { CardRef } from '../../core/cards';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';

export function PileView({
  card,
  label,
  tag,
  clickable = false,
  disabled = false,
  highlight = false,
  onClick,
}: {
  card: CardRef | null;
  label: string;
  tag?: string;
  clickable?: boolean;
  disabled?: boolean;
  highlight?: boolean;
  onClick?: () => void;
}) {
  const ariaLabel = card
    ? `${label}，顶牌 ${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}）${tag ? `，${tag}` : ''}`
    : `${label}，空${tag ? `，${tag}` : ''}`;

  return (
    <button
      type="button"
      className={`gt-pile${clickable ? ' gt-pile--clickable' : ''}${highlight ? ' gt-pile--hint' : ''}`}
      disabled={disabled || !clickable}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      {tag && <span className="gt-pile__tag">{tag}</span>}
      {card ? (
        <CardView type={card.type} color={card.color} size="hand" compact rule="short" num="" />
      ) : (
        <span className="gt-pile__empty">空</span>
      )}
      <span className="gt-pile__cap">{label}</span>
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
      aria-label={`牌库，还剩 ${count} 张${tag ? `，${tag}` : ''}${clickable ? '，点击抽 2 选 1' : ''}`}
    >
      {tag && <span className="gt-pile__tag">{tag}</span>}
      <span className="gt-deck__stack">
        <CardView type="crab" color="deepBlue" size="hand" compact back />
        <span className="gt-deck__count">{count}</span>
      </span>
      <span className="gt-pile__cap">牌库</span>
    </button>
  );
}
