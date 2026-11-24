import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import {
  getDrawChoiceHint,
  getDrawPileUi,
  getForcedDiscardPile,
} from '../draw-choice-hints';

let seq = 0;
function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}-${seq}`, type, color };
}

describe('draw choice hints', () => {
  it('marks a candidate that completes a hand pair and reports the score delta', () => {
    const hand = [card('crab')];
    const candidate = card('crab');
    const hint = getDrawChoiceHint(candidate, hand, hand);
    expect(hint.canPair).toBe(true);
    expect(hint.scoreDelta).toBe(1);
    expect(hint.breakdown.pairs).toBe(1);
  });

  it('reports collector progress including the candidate', () => {
    const hand = [card('shell'), card('shell')];
    const candidate = card('shell');
    const hint = getDrawChoiceHint(candidate, hand, hand);
    expect(hint.showProgress).toBe(true);
    expect(hint.detail.short).toBe('3/6 张 · 4 分');
    expect(hint.scoreDelta).toBe(2);
    expect(hint.breakdown.collection).toBe(2);
  });

  it('reports multiplier target count and its score delta', () => {
    const ownCards = [card('boat'), card('boat')];
    const candidate = card('lighthouse');
    const hint = getDrawChoiceHint(candidate, ownCards, ownCards);
    expect(hint.multiplierTargetName).toBe('船');
    expect(hint.multiplierTargetCount).toBe(2);
    expect(hint.breakdown.multipliers).toBe(2);
  });

  it('reports mermaid color coverage before and after', () => {
    const ownCards = [card('mermaid', 'white')];
    const candidate = card('mermaid', 'pink');
    const hint = getDrawChoiceHint(candidate, [], ownCards);
    expect(hint.mermaidColorsAfter).toBeGreaterThan(hint.mermaidColorsBefore);
  });

  it('does not treat a played table card as a hand pair partner', () => {
    const table = [card('fish')];
    const candidate = card('fish');
    const hint = getDrawChoiceHint(candidate, [], table);
    expect(hint.canPair).toBe(false);
    expect(hint.scoreDelta).toBe(1);
  });

  it('flags the fourth mermaid as an immediate win', () => {
    const ownCards = [card('mermaid', 'white'), card('mermaid', 'white'), card('mermaid', 'white')];
    const candidate = card('mermaid', 'white');
    const hint = getDrawChoiceHint(candidate, [], ownCards);
    expect(hint.winNow).toBe(true);
    expect(hint.showProgress).toBe(true);
  });
});

describe('draw pile ui by step', () => {
  it('locks both piles while choosing the hand card', () => {
    expect(getDrawPileUi(1, 0, null)).toEqual({
      clickable: false,
      disabled: true,
      locked: true,
      highlight: false,
      tag: '先选牌',
    });
    expect(getDrawPileUi(1, 1, 0).tag).toBe('先选牌');
  });

  it('lights both piles in step two when neither is forced', () => {
    expect(getDrawPileUi(2, 0, null)).toMatchObject({
      clickable: true,
      tag: '放这里',
    });
    expect(getDrawPileUi(2, 1, null).tag).toBe('放这里');
  });

  it('only lights the empty pile when the other pile is occupied', () => {
    expect(getDrawPileUi(2, 1, 1)).toMatchObject({
      clickable: true,
      tag: '空堆 · 只能放这里',
    });
    expect(getDrawPileUi(2, 0, 1)).toMatchObject({
      clickable: false,
      locked: true,
      tag: '不可选',
    });
  });
});

describe('forced discard pile', () => {
  it('returns null when neither or both piles are empty', () => {
    expect(getForcedDiscardPile([false, false])).toBeNull();
    expect(getForcedDiscardPile([true, true])).toBeNull();
  });

  it('forces the only empty pile', () => {
    expect(getForcedDiscardPile([true, false])).toBe(0);
    expect(getForcedDiscardPile([false, true])).toBe(1);
  });
});
