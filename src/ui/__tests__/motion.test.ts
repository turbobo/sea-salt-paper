import { describe, expect, it } from 'vitest';
import type { LastEffect } from '../../core/types';
import { buildFlightFrames, formatScoreDelta, shouldAnimateObserverSteal } from '../motion';

const stealEffect: LastEffect = {
  type: 'steal',
  seat: 1,
  fromSeat: 0,
  card: { cardId: 'fish-1', type: 'fish', color: 'lightBlue' },
};

describe('motion helpers', () => {
  it('builds a flight with an arc and a landing overshoot', () => {
    const frames = buildFlightFrames({
      from: { x: 100, y: 100 },
      to: { x: 300, y: 400 },
      width: 60,
      height: 80,
    });
    expect(frames).toHaveLength(4);
    expect(frames[0]?.transform).toBe('translate(70px, 60px) rotate(0deg) scale(1)');
    expect(frames[1]?.transform).toBe('translate(170px, 164px) rotate(10deg) scale(1.06)');
    expect(frames[1]?.offset).toBe(0.55);
    expect(frames[2]?.transform).toBe('translate(270px, 360px) rotate(0deg) scale(1.045)');
    expect(frames[2]?.offset).toBe(0.9);
    expect(frames[3]?.transform).toBe('translate(270px, 360px) rotate(0deg) scale(1)');
    expect(frames[3]?.offset).toBe(1);
  });

  it('honours custom arc and mid scale', () => {
    const frames = buildFlightFrames({
      from: { x: 0, y: 0 },
      to: { x: 0, y: 0 },
      width: 40,
      height: 40,
      arc: -20,
      midScale: 1.2,
      rotation: -8,
    });
    expect(frames[1]?.transform).toBe('translate(-20px, -40px) rotate(-8deg) scale(1.2)');
  });

  it('formats score deltas and hides zero', () => {
    expect(formatScoreDelta(2)).toBe('+2');
    expect(formatScoreDelta(0.4)).toBeNull();
    expect(formatScoreDelta(0)).toBeNull();
    expect(formatScoreDelta(-3)).toBe('-3');
    expect(formatScoreDelta(Number.NaN)).toBeNull();
  });

  it('only animates steals performed by another player', () => {
    expect(shouldAnimateObserverSteal(stealEffect, 0)).toBe(true);
    expect(shouldAnimateObserverSteal(stealEffect, 1)).toBe(false);
    expect(shouldAnimateObserverSteal(stealEffect, 2)).toBe(true);
    expect(shouldAnimateObserverSteal(null, 0)).toBe(false);
    expect(
      shouldAnimateObserverSteal({ ...stealEffect, type: 'fish-draw', fromSeat: undefined }, 0),
    ).toBe(false);
  });
});