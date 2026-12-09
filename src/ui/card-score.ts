import type { CardScoreSource } from '../core/scoring';
import { PEPPER_EVENTS } from '../core/pepper';
import { CARD_NAMES, COLOR_NAMES } from './i18n/strings.zh';

export function describeCardScore(source: CardScoreSource): {
  label: string;
  detail: string;
} {
  switch (source.kind) {
    case 'duo': {
      const [first, second] = source.types;
      return {
        label: '对子',
        detail:
          first === second
            ? `${CARD_NAMES[first]} ×2 组成对子`
            : `${CARD_NAMES[first]} + ${CARD_NAMES[second]} 组成对子`,
      };
    }
    case 'collection':
      return {
        label: `${CARD_NAMES[source.type]}×${source.count}`,
        detail: `收集 ${source.count} 张${CARD_NAMES[source.type]}`,
      };
    case 'pepper': {
      const event = PEPPER_EVENTS[source.type === 'shell' ? 'dance-shells' : 'kraken'];
      return {
        label: event.name,
        detail: `${event.name} · ${event.description}`,
      };
    }
    case 'seahorse':
      return {
        label: `代${CARD_NAMES[source.type]}`,
        detail: `海马代替 1 张${CARD_NAMES[source.type]}增加的收集分`,
      };
    case 'multiplier':
      return {
        label: `${CARD_NAMES[source.type]}×${source.count}`,
        detail: `${source.count} 张${CARD_NAMES[source.type]}，每张 ${source.perCard} 分`,
      };
    case 'mermaid':
      return {
        label: `${COLOR_NAMES[source.color]}×${source.points}`,
        detail: `美人鱼计入 ${source.points} 张${COLOR_NAMES[source.color]}色牌`,
      };
    case 'starfish':
      return {
        label: '三人组',
        detail: '海星与对子组成三人组的额外分',
      };
  }
}