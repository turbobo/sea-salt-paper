import { describe, expect, it } from 'vitest';
import { getTurnNotice, type TurnSnapshot } from '../turn-notice-state';

function snapshot(overrides: Partial<TurnSnapshot> = {}): TurnSnapshot {
  return { active: true, seat: 0, round: 1, phase: 'turn-draw', ...overrides };
}

describe('turn notice state', () => {
  it('shows when the local seat enters its turn', () => {
    expect(getTurnNotice(null, snapshot())).toBe('turn');
    expect(
      getTurnNotice(snapshot({ active: false, seat: 1 }), snapshot({ seat: 0 })),
    ).toBe('turn');
  });

  it('does not repeat on same-turn phase updates', () => {
    expect(
      getTurnNotice(snapshot({ phase: 'turn-choice' }), snapshot({ phase: 'turn-action' })),
    ).toBeNull();
    expect(
      getTurnNotice(snapshot({ phase: 'turn-action' }), snapshot({ phase: 'pending-crab' })),
    ).toBeNull();
  });

  it('detects an extra turn after a boat duo', () => {
    expect(
      getTurnNotice(snapshot({ phase: 'turn-action' }), snapshot({ phase: 'turn-draw' })),
    ).toBe('extra');
  });

  it('does not show while waiting or at round end', () => {
    expect(getTurnNotice(snapshot({ active: false }), snapshot({ active: false }))).toBeNull();
    expect(getTurnNotice(null, snapshot({ phase: 'round-end' }))).toBeNull();
    expect(getTurnNotice(null, snapshot({ phase: 'game-over' }))).toBeNull();
  });

  it('shows for a new round even when the seat is unchanged', () => {
    expect(
      getTurnNotice(snapshot({ round: 1, phase: 'round-end' }), snapshot({ round: 2 })),
    ).toBe('turn');
  });
});