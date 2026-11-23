import type { GameLogEntry, PublicPlayer } from '../core/types';
import { CARD_NAMES, COLOR_NAMES } from './i18n/strings.zh';

const DUO_LABELS: Record<NonNullable<GameLogEntry['duo']>, string> = {
  crab: '螃蟹 ×2',
  boat: '船 ×2',
  fish: '鱼 ×2',
  'shark-swimmer': '鲨鱼 + 游泳者',
};

const EFFECT_COPY: Record<string, string> = {
  crab: '翻看弃牌堆 · 取 1 张',
  'crab-empty': '弃牌堆为空 · 效果跳过',
  boat: '获得一个额外回合',
  'boat-no-extra': 'LAST CHANCE · 不触发额外回合',
  fish: '从牌库顶抽 1 张',
  'fish-empty': '牌库已空 · 未抽牌',
  steal: '偷 1 张',
  'steal-none': '没有可偷的对手',
};

export function formatLogEntry(
  entry: GameLogEntry,
  players: readonly PublicPlayer[],
): { title: string; sub: string } {
  const name = players[entry.seat]?.name ?? '玩家';
  const cardText = entry.card
    ? `${CARD_NAMES[entry.card.type]}（${COLOR_NAMES[entry.card.color]}）`
    : '';
  switch (entry.kind) {
    case 'take-discard':
      return { title: `${name} 取走弃牌堆顶牌`, sub: cardText };
    case 'draw-deck':
      if (entry.count === 1) {
        return {
          title: `${name} 抽走牌库最后 1 张`,
          sub: '直接加入手牌 · 牌面不公开',
        };
      }
      return { title: `${name} 从牌库抽 2 选 1`, sub: '保留 1 张 · 弃 1 张' };
    case 'discard':
      return { title: `${name} 弃掉一张牌`, sub: cardText };
    case 'crab-pick': {
      const pileName = entry.pile === 1 ? '弃牌堆 · 贰' : '弃牌堆 · 壹';
      return {
        title: `${name} 翻 ${pileName} 取牌`,
        sub: entry.card ? `${cardText} · 牌面公开` : '取走 1 张 · 牌面不公开',
      };
    }
    case 'play-duo': {
      const target =
        entry.targetSeat === undefined
          ? ''
          : ` · 目标 ${players[entry.targetSeat]?.name ?? '?'}`;
      return {
        title: `${name} 打出 ${DUO_LABELS[entry.duo ?? 'crab']}`,
        sub: `${EFFECT_COPY[entry.effect ?? ''] ?? ''}${target}`,
      };
    }
    case 'declare':
      return {
        title: `${name} 宣言 ${entry.mode === 'stop' ? '停手' : '最后机会'}`,
        sub: entry.mode === 'stop' ? '本轮立即结算' : '进入 LAST CHANCE',
      };
    case 'auto-play':
      return { title: `${name} 离线超时`, sub: '系统自动代打最简操作' };
  }
}
