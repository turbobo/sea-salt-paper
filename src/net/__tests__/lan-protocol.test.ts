import { describe, expect, it } from 'vitest';
import { isGameRelay } from '../lan-protocol';
import { createGame } from '../../core/engine';
import { toPrivateState, toPublicState } from '../protocol';

describe('lan protocol', () => {
  it('accepts valid action and view relays', () => {
    expect(isGameRelay({ kind: 'action', action: { kind: 'draw-deck' } })).toBe(true);
    expect(isGameRelay({ kind: 'error', message: '房间已满' })).toBe(true);

    const state = createGame({ names: ['A', 'B'], seed: 5 });
    expect(
      isGameRelay({
        kind: 'view',
        publicState: toPublicState(state),
        privateState: toPrivateState(state, 0),
      }),
    ).toBe(true);
  });

  it('rejects malformed action/view relays', () => {
    expect(isGameRelay(null)).toBe(false);
    expect(isGameRelay({ kind: 'action' })).toBe(false);
    expect(isGameRelay({ kind: 'action', action: { kind: 'take-discard', pile: 9 } })).toBe(false);
    expect(isGameRelay({ kind: 'view', publicState: {}, privateState: null })).toBe(false);
    expect(isGameRelay({ kind: 'error' })).toBe(false);
    expect(isGameRelay({ kind: 'unknown' })).toBe(false);
  });
});
