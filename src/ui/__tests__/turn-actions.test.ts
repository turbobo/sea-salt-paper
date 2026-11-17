import { describe, expect, it } from 'vitest';
import {
  getLastChanceRemaining,
  getStampCopy,
  getWaitingHint,
  isNextSeat,
  needsEndTurnConfirmation,
} from '../turn-actions';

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

  it('marks the seat after the current player as next', () => {
    expect(isNextSeat(3, 0, 1)).toBe(true);
    expect(isNextSeat(3, 2, 0)).toBe(true);
    expect(isNextSeat(3, 0, 2)).toBe(false);
    expect(isNextSeat(1, 0, 0)).toBe(false);
  });

  it('builds stamp copy for own and other turns', () => {
    const players = [{ name: '你' }, { name: '阿福' }, { name: '小美' }];
    expect(getStampCopy(players, 0, 0)).toEqual({ main: '轮到你了', sub: 'YOUR TURN' });
    expect(getStampCopy(players, 1, 0)).toEqual({ main: '轮到 阿福', sub: 'NEW TURN' });
    expect(getStampCopy([], 0, 0)).toEqual({ main: '轮到你了', sub: 'YOUR TURN' });
  });

  it('builds waiting hint with next-turn context', () => {
    const players = [{ name: '你' }, { name: '阿福' }, { name: '小美' }];
    expect(getWaitingHint(players, 1, 0, 'turn-draw')).toBe('等待 阿福 操作…');
    expect(getWaitingHint(players, 2, 0, 'turn-draw')).toBe('等待 小美 操作…（下一个轮到你）');
    expect(getWaitingHint(players, 1, 0, 'round-end')).toBe('查看结算结果');
  });
});
