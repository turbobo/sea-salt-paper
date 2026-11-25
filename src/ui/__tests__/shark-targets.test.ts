import { describe, expect, it } from 'vitest';
import type { PublicPlayer } from '../../core/types';
import { getStealTargets } from '../shark-targets';

function player(overrides: Partial<PublicPlayer> & Pick<PublicPlayer, 'seat'>): PublicPlayer {
  return {
    name: `P${overrides.seat}`,
    handCount: 2,
    table: [],
    revealedHand: null,
    score: 0,
    connected: true,
    protected: false,
    ...overrides,
  };
}

describe('shark steal targets', () => {
  it('excludes self, empty hands and protected players', () => {
    const players = [
      player({ seat: 0 }),
      player({ seat: 1 }),
      player({ seat: 2, handCount: 0 }),
      player({ seat: 3, protected: true }),
    ];
    expect(getStealTargets(players, 0).map((item) => item.seat)).toEqual([1]);
  });

  it('excludes revealed players (last-chance declarer)', () => {
    const players = [
      player({ seat: 0 }),
      player({ seat: 1 }),
      player({
        seat: 2,
        revealedHand: [{ cardId: 'c1', type: 'fish', color: 'yellow' }],
      }),
    ];
    expect(getStealTargets(players, 0).map((item) => item.seat)).toEqual([1]);
  });

  it('keeps multiple eligible opponents for player choice', () => {
    const players = [
      player({ seat: 0 }),
      player({ seat: 1 }),
      player({ seat: 2 }),
      player({ seat: 3, handCount: 0 }),
    ];
    expect(getStealTargets(players, 0).map((item) => item.seat)).toEqual([1, 2]);
  });
});
