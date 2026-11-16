import { CARD_COLORS, CARD_TYPES, type CardRef } from '../core/cards';

const TYPE_RANK = new Map(CARD_TYPES.map((type, index) => [type, index]));
const COLOR_RANK = new Map(CARD_COLORS.map((color, index) => [color, index]));

/**
 * 只改显示顺序，不改变手牌数据与 cardId；同类型、同颜色保持原获得顺序。
 */
export function sortHand(cards: readonly CardRef[]): CardRef[] {
  return [...cards].sort((left, right) => {
    const typeDiff = (TYPE_RANK.get(left.type) ?? 0) - (TYPE_RANK.get(right.type) ?? 0);
    if (typeDiff !== 0) {
      return typeDiff;
    }
    return (COLOR_RANK.get(left.color) ?? 0) - (COLOR_RANK.get(right.color) ?? 0);
  });
}

export function groupHand(cards: readonly CardRef[]): CardRef[][] {
  const groups: CardRef[][] = [];
  for (const card of sortHand(cards)) {
    const last = groups[groups.length - 1];
    if (last && last[0]?.type === card.type) {
      last.push(card);
    } else {
      groups.push([card]);
    }
  }
  return groups;
}