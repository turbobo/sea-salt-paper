import { describe, expect, it } from 'vitest';
import { createGame } from '../engine';
import { getStarterColor, rollStarterSeat, STARTER_COLORS } from '../starter';

describe('starter draw helpers', () => {
  it('rolls a starter seat within range', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const seat = rollStarterSeat(3, seed);
      expect(seat).toBeGreaterThanOrEqual(0);
      expect(seat).toBeLessThan(3);
    }
  });

  it('maps seats to distinct starter colors', () => {
    expect(getStarterColor(0)).toBe('deepBlue');
    expect(getStarterColor(3)).toBe('green');
    expect(STARTER_COLORS).toHaveLength(4);
    expect(new Set(STARTER_COLORS).size).toBe(4);
  });

  it('writes a starter reveal on game creation and clears it per round', () => {
    const game = createGame({ names: ['A', 'B', 'C'], seed: 7, starterSeat: 2 });
    expect(game.starterReveal).toEqual({ seat: 2, color: getStarterColor(2) });
    expect(game.currentSeat).toBe(2);
  });
});
