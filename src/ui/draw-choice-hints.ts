import type { CardRef } from '../core/cards';
import { scoreCards } from '../core/scoring';
import { getCardDetail, type CardDetail } from './card-details';
import { duoPartners } from './duo-hints';

const PROGRESS_TYPES = new Set(['shell', 'octopus', 'penguin', 'sailor', 'mermaid']);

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

export interface DrawPileUi {
  clickable: boolean;
  disabled: boolean;
  locked: boolean;
  highlight: boolean;
  tag?: string;
}

export function getDrawPileUi(
  step: 1 | 2,
  pile: 0 | 1,
  forcedPile: 0 | 1 | null,
): DrawPileUi {
  if (step === 1) {
    return {
      clickable: false,
      disabled: true,
      locked: true,
      highlight: false,
      tag: '先选牌',
    };
  }
  if (forcedPile !== null && forcedPile !== pile) {
    return {
      clickable: false,
      disabled: true,
      locked: true,
      highlight: false,
      tag: '不可选',
    };
  }
  return {
    clickable: true,
    disabled: false,
    locked: false,
    highlight: true,
    tag: forcedPile === pile ? '空堆 · 只能放这里' : '放这里',
  };
}

export interface DrawChoiceHint {
  detail: CardDetail;
  canPair: boolean;
  scoreDelta: number;
  showProgress: boolean;
  winNow: boolean;
}

export function getDrawChoiceHint(
  card: CardRef,
  hand: readonly CardRef[],
  ownCards: readonly CardRef[],
): DrawChoiceHint {
  const withCard = [...ownCards, card];
  const mermaidCount = withCard.filter((item) => item.type === 'mermaid').length;
  return {
    detail: getCardDetail(card, withCard),
    canPair: duoPartners(card, hand).length > 0,
    scoreDelta: Math.max(0, scoreCards(withCard).cardPoints - scoreCards(ownCards).cardPoints),
    showProgress: PROGRESS_TYPES.has(card.type),
    winNow: card.type === 'mermaid' && mermaidCount >= 4,
  };
}
