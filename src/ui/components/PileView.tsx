import { CardView } from './CardView';
import type { DemoCard } from '../screens/game-table-demo';

export function PileView({
  card,
  label,
  target = false,
}: {
  card: DemoCard;
  label: string;
  target?: boolean;
}) {
  return (
    <div className={`gt-pile${target ? ' gt-pile--target' : ''}`}>
      <CardView type={card.type} color={card.color} size="hand" compact num="" />
      <div className="gt-pile__cap">{label}</div>
    </div>
  );
}

export function DeckPile({ count }: { count: number }) {
  return (
    <div className="gt-pile gt-deck">
      <div className="gt-deck__stack">
        <CardView type="crab" color="deepBlue" size="hand" compact back />
        <div className="gt-deck__count">{count}</div>
      </div>
      <div className="gt-pile__cap">牌库</div>
    </div>
  );
}
