import { describe, expect, it } from 'vitest';
import { getGoalProgress, getNextStarterName } from '../round-goal';

describe('round goal helpers', () => {
  it('uses 40/35/30 as the target by player count', () => {
    expect(getGoalProgress(12, 2).target).toBe(40);
    expect(getGoalProgress(12, 3).target).toBe(35);
    expect(getGoalProgress(12, 4).target).toBe(30);
  });

  it('calculates remaining points without going below zero', () => {
    expect(getGoalProgress(12, 3)).toEqual({ target: 35, remaining: 23, reached: false });
    expect(getGoalProgress(35, 3)).toEqual({ target: 35, remaining: 0, reached: true });
    expect(getGoalProgress(41, 3)).toEqual({ target: 35, remaining: 0, reached: true });
  });

  it('starts the next round with the seat after the round ender', () => {
    const players = [
      { seat: 0, name: '你' },
      { seat: 1, name: '阿福' },
      { seat: 2, name: '小美' },
    ];
    expect(getNextStarterName(players, 0)).toBe('阿福');
    expect(getNextStarterName(players, 2)).toBe('你');
    expect(getNextStarterName([], 0)).toBe('');
  });
});
