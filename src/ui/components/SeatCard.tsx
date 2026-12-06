import type { CSSProperties } from 'react';
import { CardView } from './CardView';
import { getStarterColor } from '../../core/starter';
import { getTableCardGroups } from '../table-card-groups';
import type { PublicPlayer } from '../../core/types';
import type { CardRef } from '../../core/cards';
import { scoreCardsWithSources, type CardScoreSource, type ScoreOptions } from '../../core/scoring';

export function PlayerPanelHeader({
  player,
  status,
  emoji,
  self = false,
  cardPoints,
  open,
  onOpenDetails,
}: {
  player: PublicPlayer;
  status?: string;
  emoji?: string;
  self?: boolean;
  cardPoints?: number;
  open: boolean;
  onOpenDetails: (anchor: HTMLButtonElement) => void;
}) {
  return (
    <header className="gt-player-heading">
      <span
        className="gt-player-heading__pin"
        style={{ background: `var(--gc-${getStarterColor(player.seat)})` }}
        aria-hidden="true"
      >
        {player.name.charAt(0)}
      </span>
      <div className="gt-player-heading__identity">
        <b title={player.name}>{player.name}</b>
        {status && <small>{status}</small>}
      </div>
      {emoji && (
        <span className="gt-player-heading__reaction" role="status" aria-label={`${player.name} 发送了表情 ${emoji}`}>
          {emoji}
        </span>
      )}
      <div className="gt-player-heading__scores">
        <span
          className="gt-player-heading__score"
          role="status"
          aria-label={cardPoints === undefined ? '本轮卡牌分待公开' : `本轮卡牌分 ${cardPoints}`}
          title={cardPoints === undefined ? '摊牌后显示本轮卡牌分' : undefined}
        >
          {self ? '本轮卡牌分' : '卡牌分'} <b>{cardPoints ?? '—'}</b>
        </span>
        <span className="gt-player-heading__score gt-player-heading__score--total" role="status" aria-label={`本局总分 ${player.score}`}>
          {self ? '本局总分' : '总分'} <b>{player.score}</b>
        </span>
      </div>
      <button
        type="button"
        className="gt-player-heading__details"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={self ? '查看我的面板详情' : `查看${player.name}的面板详情`}
        onClick={(event) => onOpenDetails(event.currentTarget)}
      >
        详情
      </button>
    </header>
  );
}

function PublicMiniCard({ card, scoreSource }: { card: CardRef; scoreSource?: CardScoreSource }) {
  return <CardView type={card.type} color={card.color} size="mini" compact rule="tag" num="" scoreSource={scoreSource} />;
}

export function SeatCard({
  player,
  isTurn,
  isNext = false,
  alert = false,
  boatWake = false,
  pairLanding = false,
  bot = false,
  thinking = false,
  scoreOptions,
  emoji,
  detailsOpen,
  onOpenDetails,
}: {
  player: PublicPlayer;
  isTurn: boolean;
  isNext?: boolean;
  alert?: boolean;
  boatWake?: boolean;
  pairLanding?: boolean;
  bot?: boolean;
  thinking?: boolean;
  scoreOptions?: ScoreOptions;
  emoji?: string;
  detailsOpen: boolean;
  onOpenDetails: (anchor: HTMLButtonElement) => void;
}) {
  const groups = getTableCardGroups(player);
  const revealedHand = player.revealedHand;
  const score = revealedHand === null
    ? null
    : scoreCardsWithSources([...player.table, ...revealedHand], scoreOptions, groups);
  const handCount = revealedHand?.length ?? player.handCount;
  const status = isTurn ? (bot && thinking ? '思考中' : '行动中') : isNext ? '下一个' : undefined;

  return (
    <section
      data-seat={player.seat}
      aria-label={player.name}
      aria-current={isTurn || undefined}
      className={`gt-seat gt-player-panel${isTurn ? ' gt-player-panel--turn' : ''}${isNext ? ' gt-seat--next' : ''}${alert ? ' gt-seat--alert' : ''}${revealedHand !== null ? ' gt-seat--shown' : ''}${pairLanding ? ' gt-seat--pair-landing' : ''}${player.connected ? '' : ' gt-seat--offline'}`}
    >
      {boatWake && <span className="gt-seat__wake" aria-hidden="true" />}
      {pairLanding && <span className="gt-seat__pair-stamp" aria-hidden="true">对子 +1</span>}
      <PlayerPanelHeader
        player={player}
        status={status}
        emoji={emoji}
        cardPoints={score?.breakdown.cardPoints}
        open={detailsOpen}
        onOpenDetails={onOpenDetails}
      />
      <div
        className="gt-seat-hand"
        role="group"
        aria-label={`${player.name}${revealedHand ? '已公开的手牌' : '的手牌'}，${handCount} 张`}
      >
        {handCount > 0 ? (
          <div
            className="gt-seat-hand__cards"
            aria-hidden={revealedHand === null || undefined}
            style={{
              '--seat-hand-count': handCount,
              '--seat-hand-intervals': Math.max(1, handCount - 1),
            } as CSSProperties}
          >
            {revealedHand
              ? revealedHand.map((card) => <PublicMiniCard card={card} key={card.cardId} scoreSource={score?.byCard.get(card.cardId)} />)
              : Array.from({ length: handCount }, (_, index) => (
                  <CardView key={index} type="crab" color="deepBlue" size="mini" compact back />
                ))}
          </div>
        ) : (
          <span className="gt-seat-hand__empty">手牌为空</span>
        )}
      </div>
      <div className="gt-player-cards" role="group" aria-label="打出的牌">
        <span className="gt-player-cards__label">{groups.length === 0 ? '暂无对子' : '已打出'}</span>
        {groups.map((group) => (
          <div className="gt-player-cards__group" key={group.map((card) => card.cardId).join('|')}>
            {group.map((card) => <PublicMiniCard card={card} key={card.cardId} scoreSource={score?.byCard.get(card.cardId)} />)}
          </div>
        ))}
      </div>
    </section>
  );
}
