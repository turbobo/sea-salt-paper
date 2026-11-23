import {
  CARDS,
  CARD_TYPES,
  COLOR_QUOTA,
  TYPE_META,
  type CardColor,
  type CardRef,
  type CardType,
} from '../core/cards';
import { scoreCards } from '../core/scoring';
import type { BotObservation, BotPlayerObservation } from './types';
import { publicCardValue } from './valuation';

export interface PublicKnowledge {
  knownIds: ReadonlySet<string>;
  remainingByType: Record<CardType, number>;
  remainingByColor: Record<CardColor, number>;
  unseenAverageValue: number;
  highValueRemaining: number;
  nextSeat: number;
}

/**
 * 挑战难度可用的公开牌记忆：只统计公开出现过的牌 + 自己的手牌/桌面。
 * 对手手牌与牌库顺序不在 knownIds 中，因此仍属于未知范围。
 */
export function buildPublicKnowledge(observation: BotObservation): PublicKnowledge {
  const known = new Map<string, CardRef>();
  for (const card of [...observation.seenCards, ...observation.hand, ...observation.table]) {
    known.set(card.cardId, card);
  }

  const remainingByType = Object.fromEntries(
    CARD_TYPES.map((type) => [type, TYPE_META[type].total]),
  ) as Record<CardType, number>;
  const remainingByColor: Record<CardColor, number> = { ...COLOR_QUOTA };

  for (const card of known.values()) {
    remainingByType[card.type] = Math.max(0, remainingByType[card.type] - 1);
    remainingByColor[card.color] = Math.max(0, remainingByColor[card.color] - 1);
  }

  const unseen = CARDS.filter((card) => !known.has(card.cardId));
  const unseenAverageValue =
    unseen.length > 0
      ? unseen.reduce((sum, card) => sum + publicCardValue(card), 0) / unseen.length
      : 0;
  const nextSeat =
    observation.lastChancePendingSeats[0] ??
    (observation.seat + 1) % Math.max(1, observation.players.length);

  return {
    knownIds: new Set(known.keys()),
    remainingByType,
    remainingByColor,
    unseenAverageValue,
    highValueRemaining: unseen.filter((card) => publicCardValue(card) >= 1.4).length,
    nextSeat,
  };
}

export function opponentThreat(
  player: BotPlayerObservation,
  knowledge: PublicKnowledge,
): number {
  const tablePoints = scoreCards(player.table).cardPoints;
  const expectedHand =
    player.handCount * (0.7 + knowledge.unseenAverageValue * 0.6) +
    Math.min(player.handCount, knowledge.highValueRemaining) * 0.2;
  return tablePoints + expectedHand;
}

/** 一张牌对某个对手的潜在威胁：牌本身价值 + 公开桌面协同 + 稀缺度。 */
export function cardThreat(
  card: CardRef,
  player: BotPlayerObservation | undefined,
  knowledge: PublicKnowledge,
): number {
  const base = publicCardValue(card);
  if (!player) {
    return base;
  }
  const handFactor = 0.45 + Math.min(player.handCount, 5) * 0.08;
  let threat = base * handFactor;
  if (player.table.some((item) => item.type === card.type)) {
    threat += 0.15;
  }
  if (player.table.some((item) => item.color === card.color)) {
    threat += 0.1;
  }
  if (knowledge.remainingByType[card.type] <= 1) {
    threat += 0.15;
  }
  return threat;
}
