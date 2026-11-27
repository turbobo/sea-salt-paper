import { describe, expect, it } from 'vitest';
import type { LastEffect } from '../../core/types';
import {
  buildFlightFrames,
  countUpValue,
  findNewPair,
  flightArc,
  flightDurationMs,
  formatScoreDelta,
  planFlight,
  shouldAnimateObserverSteal,
} from '../motion';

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

  it('scales flight duration by distance and platform', () => {
    expect(flightDurationMs(60)).toBe(240);
    expect(flightDurationMs(200)).toBe(300);
    expect(flightDurationMs(350)).toBe(360);
    expect(flightDurationMs(500)).toBe(440);
    expect(flightDurationMs(500, 0.9)).toBe(396);
    expect(flightDurationMs(500, 0.85)).toBe(374);
  });

  it('clamps the arc to the distance', () => {
    expect(flightArc(60)).toBe(12);
    expect(flightArc(200)).toBe(36);
    expect(flightArc(500)).toBe(46);
  });

  it('finds exactly one newly landed pair', () => {
    const cards = [
      { cardId: 'crab-1', type: 'crab' as const, color: 'deepBlue' as const },
      { cardId: 'crab-2', type: 'crab' as const, color: 'pink' as const },
      { cardId: 'boat-1', type: 'boat' as const, color: 'green' as const },
      { cardId: 'boat-2', type: 'boat' as const, color: 'yellow' as const },
    ];
    expect(findNewPair(cards.slice(0, 2), new Set())).toEqual(cards.slice(0, 2));
    expect(findNewPair(cards, new Set(['crab-1', 'crab-2']))).toEqual(cards.slice(2));
    expect(findNewPair(cards.slice(0, 3), new Set())).toBeNull();
    expect(findNewPair(cards, new Set())).toBeNull();
  });

  it('plans a flight with distance-aware duration and arc', () => {
    const plan = planFlight({ x: 0, y: 0 }, { x: 0, y: 500 }, 1);
    expect(plan.durationMs).toBe(440);
    expect(plan.arc).toBe(-46);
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

  it('counts scores up monotonically and clamps progress', () => {
    expect(countUpValue(0, 10, 0)).toBe(0);
    expect(countUpValue(0, 10, 0.5)).toBe(5);
    expect(countUpValue(7, 12, 1)).toBe(12);
    expect(countUpValue(7, 12, -1)).toBe(7);
    expect(countUpValue(7, 12, 2)).toBe(12);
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