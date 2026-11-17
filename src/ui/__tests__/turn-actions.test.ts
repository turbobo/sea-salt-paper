import { describe, expect, it } from 'vitest';
import { getLastChanceRemaining, needsEndTurnConfirmation } from '../turn-actions';

describe('turn actions', () => {
  it('requires a second confirmation only when a useful action remains', () => {
    expect(needsEndTurnConfirmation('turn-action', true, false)).toBe(true);
    expect(needsEndTurnConfirmation('turn-action', false, true)).toBe(true);
    expect(needsEndTurnConfirmation('turn-action', false, false)).toBe(false);
    expect(needsEndTurnConfirmation('turn-draw', true, true)).toBe(false);
  });

  it('reports remaining last-chance turns only while the round is live', () => {
    expect(getLastChanceRemaining('last-chance', [1, 2], 'turn-draw')).toBe(2);
    expect(getLastChanceRemaining('last-chance', [], 'turn-draw')).toBe(0);
    expect(getLastChanceRemaining('stop', [1], 'turn-draw')).toBe(0);
    expect(getLastChanceRemaining('last-chance', [1], 'round-end')).toBe(0);
    expect(getLastChanceRemaining(null, [1], 'turn-action')).toBe(0);
  });
});
