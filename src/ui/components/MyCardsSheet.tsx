import { CardView } from './CardView';
import { TableDetailPanel } from './TableDetailPanel';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';
import { CARD_COLORS } from '../../core/cards';
import type { PrivateStealEvent, PublicPlayer } from '../../core/types';
import type { ScoreBreakdown } from '../../core/scoring';

export function MyCardsSheet({
  anchor,
  player,
  groupCount,
  breakdown,
  targetScore,
  declareThreshold,
  players,
  privateEvents,
  onClose,
}: {
  anchor: HTMLButtonElement;
  player: PublicPlayer;
  groupCount: number;
  breakdown: ScoreBreakdown;
  targetScore: number;
  declareThreshold: number;
  players: readonly PublicPlayer[];
  privateEvents: readonly PrivateStealEvent[];
  onClose: () => void;
}) {
  const declareProgress = Math.min(breakdown.cardPoints, declareThreshold);
  const scoreParts = [
    ['对子', breakdown.pairs],
    ['收集', breakdown.collection],
    ['倍率', breakdown.multipliers],
    ['美人鱼', breakdown.mermaids],
    ['海星', breakdown.starfish],
  ] as const;

  return (
    <TableDetailPanel anchor={anchor} title="我的详情" onClose={onClose}>
      <dl className="gt-detail-stats">
        <div><dt>卡牌分</dt><dd>{breakdown.cardPoints}</dd></div>
        <div><dt>总分</dt><dd>{player.score}/{targetScore}</dd></div>
        <div><dt>手牌</dt><dd>{player.handCount} 张</dd></div>
        <div><dt>桌面</dt><dd>{groupCount} 组</dd></div>
      </dl>
      <div className="my-cards__score-grid">
        {scoreParts.map(([label, points]) => (
          (label !== '海星' || points > 0) && <span key={label}>{label} <b>+{points}</b></span>
        ))}
      </div>
      {breakdown.mermaids > 0 && (
        <p className="my-cards__score-mermaid">
          美人鱼分由{breakdown.mermaidColors
            .map((color) => `${COLOR_NAMES[color]} ${breakdown.colorCounts[color]} 张`)
            .join('、')}组成。
        </p>
      )}
      <section className="gt-detail-section" aria-label="宣言进度">
        <div className="gt-detail-section__line">
          <b>宣言进度</b>
          <span>{breakdown.cardPoints}/{declareThreshold}</span>
        </div>
        <progress max={declareThreshold} value={declareProgress} aria-label="宣言所需卡牌分" />
      </section>
      <section className="gt-detail-section">
        <div className="gt-detail-section__line">
          <b>颜色统计</b>
          <span>最后机会颜色奖励 {breakdown.colorBonus}</span>
        </div>
        <ul className="gt-detail-colors">
          {CARD_COLORS.map((color) => (
            <li key={color}>
              <i style={{ background: `var(--gc-${color})` }} aria-hidden="true" />
              <span>{COLOR_NAMES[color]}</span>
              <b>{breakdown.colorCounts[color]}</b>
            </li>
          ))}
        </ul>
      </section>
      {(player.jellyfishLocked || (player.coralShells ?? 0) > 0 || player.revealedHand !== null) && (
        <p className="sheet-hint">
          {[
            player.jellyfishLocked ? '下次拿牌只能从牌库拿' : null,
            (player.coralShells ?? 0) > 0 ? `珊瑚护盾 ×${player.coralShells}` : null,
            player.revealedHand !== null ? '已摊牌' : null,
          ].filter(Boolean).join(' · ')}
        </p>
      )}
      {privateEvents.length > 0 && (
        <section className="my-cards__section my-cards__private">
          <h4>私密记录</h4>
          {[...privateEvents].reverse().map((event) => {
            const actor = players[event.actorSeat]?.name ?? '对手';
            const victim = players[event.victimSeat]?.name ?? '对手';
            return (
              <div className="my-cards__private-row" key={`steal-${event.round}-${event.id}`}>
                <span className="my-cards__private-card" aria-hidden="true">
                  <CardView type={event.card.type} color={event.card.color} size="mini" compact num="" />
                </span>
                <span className="my-cards__meta">
                  <b>{event.actorSeat === player.seat ? `你从 ${victim} 手中偷到` : `${actor} 偷走了你的`}</b>
                  <small>{CARD_NAMES[event.card.type]}（{COLOR_NAMES[event.card.color]}） · 第 {event.round} 轮</small>
                </span>
              </div>
            );
          })}
        </section>
      )}
    </TableDetailPanel>
  );
}
