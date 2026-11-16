import { CardView } from './CardView';
import type { CardRef } from '../../core/cards';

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
  return (
    <button
      type="button"
      className={`gt-pile${clickable ? ' gt-pile--clickable' : ''}${highlight ? ' gt-pile--hint' : ''}`}
      disabled={disabled || !clickable}
      onClick={onClick}
      aria-label={label}
    >
      {tag && <span className="gt-pile__tag">{tag}</span>}
      {card ? (
        <CardView type={card.type} color={card.color} size="hand" compact rule="short" num="" />
      ) : (
        <span className="gt-pile__empty">空</span>
      )}
      <span className="gt-pile__cap">{label}</span>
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
      aria-label="牌库"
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
