import { CardView } from './CardView';
import type { DemoSeat } from '../screens/game-table-demo';

export function SeatCard({ seat, isTurn }: { seat: DemoSeat; isTurn: boolean }) {
  return (
    <div
      className={`gt-seat${isTurn ? ' gt-seat--turn' : ''}${
        seat.status === 'shown' ? ' gt-seat--shown' : ''
      }`}
    >
      <div className="gt-seat__pin">{seat.name.charAt(0)}</div>
      <div className="gt-seat__info">
        <div className="gt-seat__name">
          {seat.name}
          {isTurn && <span className="gt-stamp gt-stamp--turn">行动中</span>}
          {seat.status === 'shown' && <span className="gt-stamp gt-stamp--shown">已摊牌</span>}
        </div>
        <div className="gt-seat__state">
          {seat.status === 'shown' ? '已亮牌' : `${seat.handCount} 张手牌`}
        </div>
      </div>
      <div className="gt-seat__score">
        {seat.score}
        <small>分</small>
      </div>
      {seat.status === 'shown' && seat.shownHand ? (
        <div className="gt-seat__shown">
          {seat.shownHand.map((card) => (
            <CardView
              key={`${card.type}-${card.num}`}
              type={card.type}
              color={card.color}
              size="mini"
              compact
              num=""
            />
          ))}
        </div>
      ) : (
        <div className="gt-seat__stack">
          {Array.from({ length: Math.min(seat.handCount, 3) }, (_, index) => (
            <CardView key={index} type="crab" color="deepBlue" size="mini" compact back />
          ))}
          {seat.handCount > 3 && <span className="gt-seat__more">+{seat.handCount - 3}</span>}
        </div>
      )}
    </div>
  );
}
