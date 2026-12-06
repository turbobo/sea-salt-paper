import type { CardRef, CardType, GameRules } from '../core/cards';
import { scoreCards, type ScoreOptions } from '../core/scoring';
import { getCardDetail, type CardDetail } from './card-details';
import { duoPartners } from './duo-hints';

const PROGRESS_TYPES = new Set(['shell', 'octopus', 'penguin', 'sailor', 'mermaid']);

const MULTIPLIER_TARGETS: Partial<
  Record<CardType, { targetOf: CardType; targetName: string }>
> = {
  lighthouse: { targetOf: 'boat', targetName: '船' },
  shoal: { targetOf: 'fish', targetName: '鱼' },
  colony: { targetOf: 'penguin', targetName: '企鹅' },
  captain: { targetOf: 'sailor', targetName: '水手' },
};

export function getForcedDiscardPile(
  pilesEmpty: readonly [boolean, boolean],
): 0 | 1 | null {
  if (pilesEmpty[0] && !pilesEmpty[1]) {
    return 0;
  }
  if (pilesEmpty[1] && !pilesEmpty[0]) {
    return 1;
  }
  return null;
}

export function canPlaceDrawDiscard(pile: 0 | 1, forcedPile: 0 | 1 | null): boolean {
  return forcedPile === null || forcedPile === pile;
}

export interface DrawScoreBreakdown {
  pairs: number;
  collection: number;
  multipliers: number;
  mermaids: number;
}

export interface DrawChoiceHintOptions {
  rules?: GameRules;
  waterRodeo?: boolean;
  scoreOptions?: ScoreOptions;
  mermaidWinAt?: number;
}

export interface DrawChoiceHint {
  detail: CardDetail;
  canPair: boolean;
  scoreDelta: number;
  breakdown: DrawScoreBreakdown;
  multiplierTargetCount?: number;
  multiplierTargetName?: string;
  mermaidColorsBefore: number;
  mermaidColorsAfter: number;
  showProgress: boolean;
  winNow: boolean;
  mermaidWinAt: number;
}

export function getDrawChoiceHint(
  card: CardRef,
  hand: readonly CardRef[],
  ownCards: readonly CardRef[],
  options: DrawChoiceHintOptions = {},
): DrawChoiceHint {
  const withCard = [...ownCards, card];
  const before = scoreCards(ownCards, options.scoreOptions);
  const after = scoreCards(withCard, options.scoreOptions);
  const mermaidCount = withCard.filter((item) => item.type === 'mermaid').length;
  const mermaidWinAt = options.mermaidWinAt ?? 4;
  const multiplier = MULTIPLIER_TARGETS[card.type];
  const multiplierTargetCount = multiplier
    ? ownCards.filter((item) => item.type === multiplier.targetOf).length
    : undefined;
  return {
    detail: getCardDetail(card, withCard),
    canPair:
      duoPartners(card, hand, options.rules, { waterRodeo: options.waterRodeo }).length >
      0,
    scoreDelta: Math.max(0, after.cardPoints - before.cardPoints),
    breakdown: {
      pairs: Math.max(0, after.pairs - before.pairs),
      collection: Math.max(0, after.collection - before.collection),
      multipliers: Math.max(0, after.multipliers - before.multipliers),
      mermaids: Math.max(0, after.mermaids - before.mermaids),
    },
    multiplierTargetCount,
    multiplierTargetName: multiplier?.targetName,
    mermaidColorsBefore: before.mermaidColors.length,
    mermaidColorsAfter: after.mermaidColors.length,
    showProgress: PROGRESS_TYPES.has(card.type),
    winNow: card.type === 'mermaid' && mermaidCount >= mermaidWinAt,
    mermaidWinAt,
  };
}
