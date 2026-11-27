import type { PublicPlayer, PublicPlayEvent } from '../../core/types';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';
import { CardView } from './CardView';

const DUO_LABELS: Record<PublicPlayEvent['duo'], string> = {
  crab: '螃蟹 ×2',
  boat: '船 ×2',
  fish: '鱼 ×2',
  'shark-swimmer': '鲨鱼 + 游泳者',
  'jellyfish-swimmer': '水母 + 游泳者',
  'lobster-crab': '龙虾 + 螃蟹',
  'swimmer-pair': '游泳者 ×2',
  'shark-pair': '鲨鱼 ×2',
  'starfish-trio': '对子 + 海星三人组',
};

const DUO_ICONS: Record<PublicPlayEvent['duo'], string> = {
  crab: '🦀',
  boat: '⛵',
  fish: '🐟',
  'shark-swimmer': '🦈',
  'jellyfish-swimmer': '🪼',
  'lobster-crab': '🦞',
  'swimmer-pair': '🏊',
  'shark-pair': '🦈',
  'starfish-trio': '⭐',
};

export function PublicPlayNotice({
  event,
  players,
  viewSeat,
}: {
  event: PublicPlayEvent;
  players: readonly PublicPlayer[];
  viewSeat: number;
}) {
  const actor = players.find((player) => player.seat === event.seat);
  const target =
    event.targetSeat === undefined
      ? null
      : (players.find((player) => player.seat === event.targetSeat) ?? null);
  const effect =
    event.effect === 'jellyfish'
      ? '其他玩家下回合只能从牌库抽 1 张，不能打对子或宣言'
      : event.effect === 'lobster'
        ? '从牌库顶 5 张中选 1 张'
        : event.effect === 'starfish'
          ? '三人组 +2，对子效果已取消'
          : event.effect === 'water-rodeo'
            ? event.duo === 'swimmer-pair'
              ? '查看并交换 1 张手牌'
              : '夺取对手桌面的一组对子'
            : event.effect === 'steal-ritual'
              ? '进入偷牌仪式 · 对方整理手牌'
              : event.effect === 'crab-hermit'
              ? '两个弃牌堆各取 1 张'
              : event.effect === 'crab'
                ? '翻看弃牌堆 · 取 1 张'
                : event.effect === 'crab-empty'
                  ? '弃牌堆为空 · 效果跳过'
                  : event.effect === 'boat'
                    ? '获得一个额外回合'
                    : event.effect === 'boat-no-extra'
                      ? 'LAST CHANCE · 不触发额外回合'
                      : event.effect === 'fish-sunfish'
                        ? '牌库顶 2 张加入手牌（牌面不公开）'
                        : event.effect === 'fish'
                          ? '从牌库顶抽 1 张（牌面不公开）'
                          : event.effect === 'fish-empty'
                            ? '牌库已空 · 未抽牌'
                            : event.effect === 'steal'
                              ? `从${target?.name ?? '对手'}手中偷 1 张（牌面不公开）`
                              : '没有可偷的对手';
  const cardColors = [...new Set(event.cards.map((card) => COLOR_NAMES[card.color]))];
  const colorText = cardColors.join(' / ');
  const cardLabel = event.cards
    .map((card) => `${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}）`)
    .join('、');
  const isActor = event.seat === viewSeat;

  return (
    <div
      className={`public-play public-play--effect is-${event.duo}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={`${actor?.name ?? '玩家'}打出${cardLabel}，${effect}`}
    >
      <span className="public-play__icon" aria-hidden="true">
        {DUO_ICONS[event.duo]}
      </span>
      <span className="public-play__stamp">效果</span>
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
          {isActor ? '你' : (actor?.name ?? '玩家')} 打出 {DUO_LABELS[event.duo]}
        </b>
        <span>
          {colorText} · {effect}
        </span>
      </div>
    </div>
  );
}
