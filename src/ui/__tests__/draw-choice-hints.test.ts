import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import { getDrawChoiceHint, getForcedDiscardPile } from '../draw-choice-hints';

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
  });

  it('reports collector progress including the candidate', () => {
    const hand = [card('shell'), card('shell')];
    const candidate = card('shell');
    const hint = getDrawChoiceHint(candidate, hand, hand);
    expect(hint.showProgress).toBe(true);
    expect(hint.detail.short).toBe('3/6 张 · 4 分');
    expect(hint.scoreDelta).toBe(2);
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
