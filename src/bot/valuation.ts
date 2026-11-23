import type { CardRef, CardType } from '../core/cards';
import { scoreCards } from '../core/scoring';
import type { BotObservation } from './types';

const SAME_TYPE_DUOS: CardType[] = ['crab', 'boat', 'fish'];

export function cardPointsOf(cards: readonly CardRef[]): number {
  return scoreCards(cards).cardPoints;
}

export function cardGain(cards: readonly CardRef[], card: CardRef): number {
  return cardPointsOf([...cards, card]) - cardPointsOf(cards);
}

export function partnerCount(hand: readonly CardRef[], card: CardRef): number {
  if (SAME_TYPE_DUOS.includes(card.type)) {
    return hand.filter((other) => other.type === card.type).length;
  }
  if (card.type === 'shark') {
    return hand.filter((other) => other.type === 'swimmer').length;
  }
  if (card.type === 'swimmer') {
    return hand.filter((other) => other.type === 'shark').length;
  }
  return 0;
}

/**
 * 给一张“还没进手牌”的牌估值：牌分增量为主，对子/颜色/美人鱼潜力为辅。
 * 只依赖自己的牌和公开桌面，不读取其他玩家手牌。
 */
export function cardValue(observation: BotObservation, card: CardRef): number {
  const ownCards = [...observation.hand, ...observation.table];
  const gain = cardGain(ownCards, card);
  const partners = partnerCount(observation.hand, card);
  const pairBonus =
    partners > 0
      ? card.type === 'boat'
        ? 1.8
        : card.type === 'shark' || card.type === 'swimmer'
          ? 1.4
          : 1.2
      : 0;
  const sameColor = ownCards.filter((other) => other.color === card.color).length;
  const colorBonus = sameColor > 0 ? 0.12 : 0;
  const mermaidBonus = card.type === 'mermaid' ? 0.5 : 0;
  return gain + pairBonus + colorBonus + mermaidBonus;
}

/** 只看牌本身，用于决定把哪张牌埋到弃牌堆深处。 */
export function publicCardValue(card: CardRef): number {
  if (card.type === 'boat' || card.type === 'crab' || card.type === 'fish') {
    return 1.2;
  }
  if (card.type === 'shark' || card.type === 'swimmer') {
    return 1;
  }
  if (card.type === 'mermaid') {
    return 1.6;
  }
  if (card.type === 'lighthouse' || card.type === 'shoal') {
    return 1.4;
  }
  if (card.type === 'colony' || card.type === 'captain') {
    return 1.3;
  }
  if (card.type === 'shell') {
    return 1.1;
  }
  if (card.type === 'octopus') {
    return 1;
  }
  if (card.type === 'penguin') {
    return 0.8;
  }
  return 0.7;
}

export function pickDiscardPile(
  observation: BotObservation,
  discardCard: CardRef,
): 0 | 1 {
  const [left, right] = observation.discards;
  if (left.count === 0) {
    return 0;
  }
  if (right.count === 0) {
    return 1;
  }
  const leftTopValue = left.top ? publicCardValue(left.top) : 0;
  const rightTopValue = right.top ? publicCardValue(right.top) : 0;
  if (leftTopValue !== rightTopValue) {
    return rightTopValue > leftTopValue ? 1 : 0;
  }
  // 同价值时优先把更“危险”的牌压到已有更多牌的一侧，减少给对手的顶牌价值。
  return discardCard.type === 'mermaid' && left.count < right.count ? 1 : 0;
}
