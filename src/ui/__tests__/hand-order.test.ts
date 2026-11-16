import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import { groupHand, sortHand } from '../hand-order';

let serial = 0;

function card(type: CardType, color: CardColor = 'white'): CardRef {
  serial += 1;
  return { cardId: `${type}-${serial}`, type, color };
}

describe('hand order', () => {
  it('groups same types in card type order', () => {
    const cards = [card('sailor'), card('crab'), card('fish'), card('crab'), card('sailor')];
    expect(sortHand(cards).map((item) => item.type)).toEqual([
      'crab',
      'crab',
      'fish',
      'sailor',
      'sailor',
    ]);
  });

  it('sorts colors inside a type and keeps equal cards stable', () => {
    const first = card('shell', 'pink');
    const second = card('shell', 'deepBlue');
    const third = card('shell', 'pink');
    const sorted = sortHand([first, second, third]);
    expect(sorted[0]).toBe(second);
    expect(sorted[1]).toBe(first);
    expect(sorted[2]).toBe(third);
  });

  it('builds adjacent groups and handles empty hands', () => {
    const groups = groupHand([card('fish'), card('crab'), card('fish')]);
    expect(groups.map((group) => group.map((item) => item.type))).toEqual([
      ['crab'],
      ['fish', 'fish'],
    ]);
    expect(groupHand([])).toEqual([]);
  });
});