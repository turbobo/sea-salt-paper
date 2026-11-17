import type { PublicPlayer, PublicPlayEvent } from '../../core/types';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';
import { CardView } from './CardView';

const DUO_LABELS: Record<PublicPlayEvent['duo'], string> = {
  crab: '螃蟹 ×2',
  boat: '船 ×2',
  fish: '鱼 ×2',
  'shark-swimmer': '鲨鱼 + 游泳者',
};

export function PublicPlayNotice({
  event,
  players,
}: {
  event: PublicPlayEvent;
  players: readonly PublicPlayer[];
}) {
  const actor = players.find((player) => player.seat === event.seat);
  const target =
    event.targetSeat === undefined
      ? null
      : (players.find((player) => player.seat === event.targetSeat) ?? null);
  const effect =
    event.effect === 'crab'
      ? '翻看弃牌堆 · 取 1 张'
      : event.effect === 'crab-empty'
        ? '弃牌堆为空 · 效果跳过'
        : event.effect === 'boat'
          ? '获得一个额外回合'
          : event.effect === 'boat-no-extra'
            ? 'LAST CHANCE · 不触发额外回合'
            : event.effect === 'fish'
            ? '从牌库顶抽 1 张'
            : event.effect === 'fish-empty'
              ? '牌库已空 · 未抽牌'
              : event.effect === 'steal'
                ? `从${target?.name ?? '对手'}手中偷 1 张`
                : '没有可偷的对手';
  const cardColors = event.cards.map((card) => COLOR_NAMES[card.color]);
  const colorText =
    cardColors[0] === cardColors[1]
      ? cardColors[0]
      : `${cardColors[0]} / ${cardColors[1]}`;
  const cardLabel = event.cards
    .map((card) => `${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}）`)
    .join('、');

  return (
    <div
      className="public-play"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={`${actor?.name ?? '玩家'}打出${cardLabel}，${effect}`}
    >
      <span className="public-play__stamp">公开</span>
      <div className="public-play__cards">
        {event.cards.map((card) => (
          <CardView
            key={card.cardId}
            type={card.type}
            color={card.color}
            size="mini"
            compact
            rule="tag"
            num=""
            className="public-play__card"
          />
        ))}
      </div>
      <div className="public-play__copy">
        <b>
          {actor?.name ?? '玩家'} 打出 {DUO_LABELS[event.duo]}
        </b>
        <span>
          {colorText} · {effect}
        </span>
      </div>
    </div>
  );
}
