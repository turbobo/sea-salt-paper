import type { GameLogEntry, PublicPlayer } from '../core/types';
import { CARD_NAMES, COLOR_NAMES } from './i18n/strings.zh';

const DUO_LABELS: Record<NonNullable<GameLogEntry['duo']>, string> = {
  crab: '螃蟹 ×2',
  boat: '船 ×2',
  fish: '鱼 ×2',
  'shark-swimmer': '鲨鱼 + 游泳者',
  'jellyfish-swimmer': '水母 + 游泳者',
  'lobster-crab': '龙虾 + 螃蟹',
  'swimmer-pair': '游泳者 ×2',
  'shark-pair': '鲨鱼 ×2',
  'starfish-trio': '对子 + 海星',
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
  jellyfish: '对手下回合只能抽 1 张且不能打对子/宣言',
  lobster: '从牌库顶 5 张中选 1 张',
  starfish: '三人组 +2 · 对子效果取消',
  'water-rodeo': 'Water Rodeo 效果',
  'steal-ritual': '进入偷牌仪式',
  'crab-hermit': '两个弃牌堆各取 1 张',
  'fish-sunfish': '牌库顶 2 张加入手牌',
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
          title: `${name} 从牌库抽 1 张`,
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
    case 'dolphin-draw':
      return { title: `${name} 触发海豚`, sub: '弃掉收集卡 · 从牌库补抽 1 张' };
    case 'coral-shell':
      return { title: `${name} 放下珊瑚护盾`, sub: '贝壳面朝下 · 不计分且免疫攻击' };
    case 'angelfish-take':
      return {
        title: `${name} 触发神仙鱼`,
        sub: `两堆顶同色 · 取走${entry.card ? ` ${cardText}` : ' 1 张'}`,
      };
    case 'rodeo-swap':
      return {
        title: `${name} 触发水上竞技`,
        sub: `与 ${entry.targetSeat !== undefined ? players[entry.targetSeat]?.name ?? '?' : '对手'} 交换 1 张手牌`,
      };
    case 'rodeo-steal':
      return {
        title: `${name} 触发水上竞技`,
        sub: `夺取 ${entry.targetSeat !== undefined ? players[entry.targetSeat]?.name ?? '?' : '对手'} 桌面的一组对子`,
      };
    case 'steal-result':
      return {
        title: `${name} 完成了偷牌仪式`,
        sub: `从 ${entry.targetSeat !== undefined ? players[entry.targetSeat]?.name ?? '?' : '对手'} 手牌借走 1 张 · 牌面不公开`,
      };
    case 'auto-play':
      return { title: `${name} 离线超时`, sub: '系统自动代打最简操作' };
    default:
      return { title: name, sub: '' };
  }
}
