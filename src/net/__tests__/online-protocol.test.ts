import { describe, expect, it } from 'vitest';
import {
  createEnvelope,
  makeRoomCode,
  nextSeat,
  shouldHandle,
  type OnlinePlayer,
} from '../online-protocol';

function player(clientId: string, seat: number): OnlinePlayer {
  return { clientId, name: clientId, seat };
}

describe('online protocol', () => {
  it('creates 6-digit room codes', () => {
    for (let index = 0; index < 20; index += 1) {
      expect(makeRoomCode()).toMatch(/^\d{6}$/);
    }
  });

  it('assigns the next free seat', () => {
    expect(nextSeat([])).toBe(0);
    expect(nextSeat([player('a', 0)])).toBe(1);
    expect(nextSeat([player('a', 0), player('b', 1), player('c', 3)])).toBe(2);
    expect(
      nextSeat([player('a', 0), player('b', 1), player('c', 2), player('d', 3)]),
    ).toBe(-1);
  });

  it('filters own and targeted messages', () => {
    const broadcast = createEnvelope('123456', 'p1', 'hello', {});
    expect(shouldHandle(broadcast, 'p1')).toBe(false);
    expect(shouldHandle(broadcast, 'p2')).toBe(true);

    const targeted = createEnvelope('123456', 'p1', 'welcome', {}, 'p2');
    expect(shouldHandle(targeted, 'p2')).toBe(true);
    expect(shouldHandle(targeted, 'p3')).toBe(false);
  });
});