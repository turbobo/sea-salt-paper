import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import { duoPartners, findDuo, isMixedDuo } from '../duo-hints';

let serial = 0;

function card(type: CardType, color: CardColor = 'white'): CardRef {
  serial += 1;
  return { cardId: `${type}-${serial}`, type, color };
}

describe('duo hints', () => {
  it('finds a same-type duo and a shark-swimmer duo', () => {
    const crabA = card('crab');
    const crabB = card('crab');
    const found = findDuo([card('shell'), crabA, crabB]);
    expect(found?.kind).toBe('crab');
    expect(found?.cards.map((item) => item.cardId)).toEqual([crabA.cardId, crabB.cardId]);

    const shark = card('shark');
    const swimmer = card('swimmer');
    const mixed = findDuo([shark, swimmer]);
    expect(mixed?.kind).toBe('shark-swimmer');
    expect(mixed?.cards.map((item) => item.cardId)).toEqual([shark.cardId, swimmer.cardId]);
  });

  it('returns partners for matching types only', () => {
    const shark = card('shark');
    const swimmerA = card('swimmer');
    const swimmerB = card('swimmer');
    expect(duoPartners(shark, [shark, swimmerA, swimmerB]).map((item) => item.cardId)).toEqual([
      swimmerA.cardId,
      swimmerB.cardId,
    ]);
    expect(duoPartners(card('shell'), [card('shell')])).toEqual([]);
  });

  it('returns null when nothing can pair', () => {
    expect(findDuo([card('shell'), card('octopus'), card('shark')])).toBeNull();
    expect(findDuo([])).toBeNull();
  });
});

describe('isMixedDuo', () => {
  it('distinguishes mixed and same-type pairs', () => {
    expect(isMixedDuo('shark-swimmer')).toBe(true);
    expect(isMixedDuo('jellyfish-swimmer')).toBe(true);
    expect(isMixedDuo('lobster-crab')).toBe(true);
    expect(isMixedDuo('crab')).toBe(false);
    expect(isMixedDuo('boat')).toBe(false);
    expect(isMixedDuo('fish')).toBe(false);
    expect(isMixedDuo('shark-pair')).toBe(false);
    expect(isMixedDuo('swimmer-pair')).toBe(false);
  });
});
