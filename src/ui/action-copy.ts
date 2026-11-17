import type { GameLogEntry, PublicPlayer } from '../core/types';
import { CARD_NAMES, COLOR_NAMES } from './i18n/strings.zh';

const PILE_NAMES = ['弃牌堆 · 壹', '弃牌堆 · 贰'] as const;

export interface ActionNoticeCopy {
  title: string;
  sub: string;
  tag: '拿牌' | '弃牌';
  card?: GameLogEntry['card'];
  pile?: 0 | 1;
}

export function formatActionNotice(
  entry: GameLogEntry,
  players: readonly PublicPlayer[],
): ActionNoticeCopy | null {
  const name = players[entry.seat]?.name ?? '玩家';
  const cardText = entry.card
    ? `${CARD_NAMES[entry.card.type]}（${COLOR_NAMES[entry.card.color]}）`
    : '';
  if (entry.kind === 'take-discard') {
    return {
      title: `${name} 取走 ${PILE_NAMES[entry.pile ?? 0]} 的顶牌`,
      sub: cardText ? `${cardText} · 牌面公开` : '牌面公开',
      tag: '拿牌',
      card: entry.card,
      pile: entry.pile,
    };
  }
  if (entry.kind === 'draw-deck') {
    if (entry.count === 1) {
      return {
        title: `${name} 抽走牌库最后 1 张`,
        sub: '直接加入手牌（牌面不公开）',
        tag: '拿牌',
      };
    }
    return {
      title: `${name} 从牌库抽了 2 张`,
      sub: '保留 1 张 · 弃 1 张（牌面不公开）',
      tag: '拿牌',
    };
  }
  if (entry.kind === 'discard') {
    return {
      title: `${name} 弃 ${cardText} 到 ${PILE_NAMES[entry.pile ?? 0]}`,
      sub: '弃掉的牌公开',
      tag: '弃牌',
      card: entry.card,
      pile: entry.pile,
    };
  }
  return null;
}
