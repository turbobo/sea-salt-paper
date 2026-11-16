import { CardView } from './CardView';
import type { PublicPlayer } from '../../core/types';

export function SeatCard({ player, isTurn }: { player: PublicPlayer; isTurn: boolean }) {
  const shown = player.revealedHand !== null;
  const visibleHand = player.revealedHand?.slice(0, 4) ?? [];
  const extra = shown ? Math.max(0, (player.revealedHand?.length ?? 0) - visibleHand.length) : 0;

  return (
    <div
      className={`gt-seat${isTurn ? ' gt-seat--turn' : ''}${shown ? ' gt-seat--shown' : ''}${player.connected ? '' : ' gt-seat--offline'}`}
    >
      <div className="gt-seat__pin">{player.name.charAt(0)}</div>
      <div className="gt-seat__info">
        <div className="gt-seat__name">
          <span className="gt-seat__name-text" title={player.name}>
            {player.name}
          </span>
          {isTurn && <span className="gt-stamp gt-stamp--turn">行动中</span>}
          {!player.connected && <span className="gt-stamp gt-stamp--offline">离线</span>}
          {shown && <span className="gt-stamp gt-stamp--shown">已摊牌</span>}
        </div>
        <div className="gt-seat__state">
          {shown ? '已亮牌' : `${player.handCount} 张手牌`}
        </div>
      </div>
      {shown ? (
        <div className="gt-seat__shown">
          {visibleHand.map((card) => (
            <CardView
              key={card.cardId}
              type={card.type}
              color={card.color}
              size="mini"
              compact
              num=""
            />
          ))}
          {extra > 0 && <span className="gt-seat__more">+{extra}</span>}
        </div>
      ) : (
        <div className="gt-seat__stack">
          {Array.from({ length: Math.min(player.handCount, 3) }, (_, index) => (
            <CardView key={index} type="crab" color="deepBlue" size="mini" compact back />
          ))}
          {player.handCount > 3 && <span className="gt-seat__more">+{player.handCount - 3}</span>}
        </div>
      )}
      <div className="gt-seat__score">
        {player.score}
        <small>分</small>
      </div>
    </div>
  );
}
