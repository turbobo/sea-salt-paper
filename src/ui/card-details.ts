import type { CardRef, CardType } from '../core/cards';
import { CARD_BADGES, CARD_NAMES, COLOR_NAMES } from './i18n/strings.zh';

type CollectorType = 'shell' | 'octopus' | 'penguin' | 'sailor';

const COLLECTORS: Record<CollectorType, { max: number; points: readonly number[] }> = {
  shell: { max: 6, points: [0, 0, 2, 4, 6, 8, 10] },
  octopus: { max: 5, points: [0, 0, 3, 6, 9, 12] },
  penguin: { max: 3, points: [0, 1, 3, 5] },
  sailor: { max: 2, points: [0, 0, 5] },
};

const MULTIPLIERS: Partial<Record<CardType, { targetOf: CardType; targetName: string; per: number }>> = {
  lighthouse: { targetOf: 'boat', targetName: '船', per: 1 },
  shoal: { targetOf: 'fish', targetName: '鱼', per: 1 },
  colony: { targetOf: 'penguin', targetName: '企鹅', per: 2 },
  captain: { targetOf: 'sailor', targetName: '水手', per: 3 },
};

export interface CardDetail {
  name: string;
  colorName: string;
  badge: string;
  rule: string;
  short: string;
}

function countTypes(cards: readonly CardRef[]): Partial<Record<CardType, number>> {
  const counts: Partial<Record<CardType, number>> = {};
  for (const card of cards) {
    counts[card.type] = (counts[card.type] ?? 0) + 1;
  }
  return counts;
}

/**
 * 生成手牌预览用的卡牌解释：收集进度按「手牌 + 桌面」实况计算。
 * 计分表与 core/scoring 保持一致，避免预览文案与实际得分脱节。
 */
export function getCardDetail(card: CardRef, ownCards: readonly CardRef[]): CardDetail {
  const counts = countTypes(ownCards);
  const count = counts[card.type] ?? 0;
  const base = {
    name: CARD_NAMES[card.type],
    colorName: COLOR_NAMES[card.color],
    badge: CARD_BADGES[card.type],
  };

  if (card.type === 'shell' || card.type === 'octopus' || card.type === 'penguin' || card.type === 'sailor') {
    const spec = COLLECTORS[card.type];
    const capped = Math.min(count, spec.max);
    const points = spec.points[capped] ?? 0;
    const maxPoints = spec.points[spec.max] ?? 0;
    return {
      ...base,
      rule:
        count > spec.max
          ? `已有 ${count} 张，按 ${spec.max} 张计 ${points} 分；${spec.max} 张已是最高档 ${maxPoints} 分。`
          : `已有 ${count} 张，当前计 ${points} 分；集满 ${spec.max} 张得 ${maxPoints} 分。`,
      short: `${count}/${spec.max} 张 · ${points} 分`,
    };
  }

  if (card.type === 'crab') {
    return {
      ...base,
      rule: `两张螃蟹组成一对：+1 分，并可翻看一个弃牌堆取一张。你手牌与桌面共 ${count} 张。`,
      short: '对子 +1 · 翻堆取牌',
    };
  }

  if (card.type === 'boat') {
    return {
      ...base,
      rule: `两张船组成一对：+1 分，并获得一个额外回合。你手牌与桌面共 ${count} 张。`,
      short: '对子 +1 · 额外回合',
    };
  }

  if (card.type === 'fish') {
    return {
      ...base,
      rule: `两张鱼组成一对：+1 分，并从牌库顶抽 1 张。你手牌与桌面共 ${count} 张。`,
      short: '对子 +1 · 抽牌',
    };
  }

  if (card.type === 'shark') {
    return {
      ...base,
      rule: `鲨鱼与游泳者各一张组成一对：+1 分，并偷对手一张手牌。你已有鲨鱼 ${count} 张、游泳者 ${counts.swimmer ?? 0} 张。`,
      short: '与游泳者成对',
    };
  }

  if (card.type === 'swimmer') {
    return {
      ...base,
      rule: `游泳者与鲨鱼各一张组成一对：+1 分，并偷对手一张手牌。你已有游泳者 ${count} 张、鲨鱼 ${counts.shark ?? 0} 张。`,
      short: '与鲨鱼成对',
    };
  }

  if (card.type === 'mermaid') {
    return {
      ...base,
      rule: `每张美人鱼按一种颜色的张数计分；多张美人鱼取不同颜色、从多到少。常规集齐 4 张直接获胜；「美人鱼之舞」生效时 3 张即胜。你已有 ${count} 张。`,
      short: `按颜色计分 · ${count} 张`,
    };
  }

  const multiplier = MULTIPLIERS[card.type];
  if (multiplier) {
    const targetCount = counts[multiplier.targetOf] ?? 0;
    return {
      ...base,
      rule: `每有 1 张${multiplier.targetName}，这张牌 +${multiplier.per} 分。你现有${multiplier.targetName} ${targetCount} 张，本张贡献 +${targetCount * multiplier.per} 分。`,
      short: `每张${multiplier.targetName} +${multiplier.per}`,
    };
  }

  return { ...base, rule: base.badge, short: base.badge };
}
