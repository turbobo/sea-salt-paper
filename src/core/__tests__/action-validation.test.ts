import { describe, expect, it } from 'vitest';
import { isValidAction } from '../action-validation';

describe('action validation', () => {
  it('accepts every valid action shape', () => {
    expect(isValidAction({ kind: 'draw-deck' })).toBe(true);
    expect(isValidAction({ kind: 'take-discard', pile: 0 })).toBe(true);
    expect(isValidAction({ kind: 'choose-keep', cardId: 'c1', pile: 1 })).toBe(true);
    expect(isValidAction({ kind: 'play-duo', cardIds: ['c1', 'c2'] })).toBe(true);
    expect(isValidAction({ kind: 'play-duo', cardIds: ['c1', 'c2'], targetSeat: 2 })).toBe(true);
    expect(isValidAction({ kind: 'crab-open', pile: 1 })).toBe(true);
    expect(isValidAction({ kind: 'crab-pick', cardId: 'c1' })).toBe(true);
    expect(isValidAction({ kind: 'declare', mode: 'last-chance' })).toBe(true);
    expect(isValidAction({ kind: 'end-turn' })).toBe(true);
    expect(isValidAction({ kind: 'ready', seat: 1 })).toBe(true);
    expect(isValidAction({ kind: 'confirm-starter' })).toBe(true);
    expect(isValidAction({ kind: 'next-round' })).toBe(true);
    expect(isValidAction({ kind: 'next-round', force: true })).toBe(true);
  });

  it('rejects malformed or out-of-range actions', () => {
    expect(isValidAction(null)).toBe(false);
    expect(isValidAction([])).toBe(false);
    expect(isValidAction({ kind: 'unknown' })).toBe(false);
    expect(isValidAction({ kind: 'take-discard', pile: 2 })).toBe(false);
    expect(isValidAction({ kind: 'choose-keep', cardId: 'c1', pile: -1 })).toBe(false);
    expect(isValidAction({ kind: 'choose-keep', pile: 0 })).toBe(false);
    expect(isValidAction({ kind: 'play-duo', cardIds: ['c1'] })).toBe(false);
    expect(isValidAction({ kind: 'play-duo', cardIds: ['c1', 2] })).toBe(false);
    expect(isValidAction({ kind: 'play-duo', cardIds: ['c1', 'c2'], targetSeat: '2' })).toBe(false);
    expect(isValidAction({ kind: 'declare', mode: 'bogus' })).toBe(false);
    expect(isValidAction({ kind: 'ready' })).toBe(false);
    expect(isValidAction({ kind: 'ready', seat: -1 })).toBe(false);
    expect(isValidAction({ kind: 'ready', seat: '1' })).toBe(false);
    expect(isValidAction({ kind: 'next-round', force: 'yes' })).toBe(false);
  });
});
