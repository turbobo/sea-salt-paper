import { CardView } from './CardView';
import type { CardRef } from '../../core/cards';

export function HandFan({
  cards,
  selectedIds,
  onToggle,
}: {
  cards: CardRef[];
  selectedIds: string[];
  onToggle: (cardId: string) => void;
}) {
  return (
    <div className="gt-hand">
      {cards.map((card) => (
        <button
          key={card.cardId}
          type="button"
          className="gt-hand__item"
          aria-pressed={selectedIds.includes(card.cardId)}
          aria-label={`${card.type}，点击选择`}
          onClick={() => onToggle(card.cardId)}
        >
          <CardView type={card.type} color={card.color} size="hand" compact num="" />
        </button>
      ))}
    </div>
  );
}
