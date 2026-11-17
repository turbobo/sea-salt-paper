import { describe, expect, it } from 'vitest';
import { isValidAction } from '../action-validation';
import { createGame, reduce } from '../engine';
import { createHostSession } from '../../net/session-adapters';

describe('emoji events', () => {
  it('records an emoji without advancing the turn', () => {
    const game = createGame({ names: ['A', 'B'], seed: 3, starterSeat: 0 });
    const result = reduce(game, { kind: 'send-emoji', emoji: '😀' });
    expect(result.error).toBeUndefined();
    expect(result.state.emojiEvent).toEqual({ id: 1, seat: 0, emoji: '😀' });
    expect(result.state.phase).toBe('turn-draw');
    expect(result.state.currentSeat).toBe(0);
  });

  it('rejects empty or oversized emoji payloads', () => {
    const game = createGame({ names: ['A', 'B'], seed: 3, starterSeat: 0 });
    expect(reduce(game, { kind: 'send-emoji', emoji: '' }).error).toBe('invalid action');
    expect(reduce(game, { kind: 'send-emoji', emoji: '😀😀😀😀😀😀😀😀😀' }).error).toBe(
      'invalid action',
    );
    expect(isValidAction({ kind: 'send-emoji', emoji: 42 })).toBe(false);
    expect(isValidAction({ kind: 'send-emoji', emoji: '👍' })).toBe(true);
  });

  it('lets non-current guests send emoji through the host', () => {
    const host = createHostSession({
      names: ['A', 'B', 'C'],
      sendToSeat: () => undefined,
      initialState: createGame({ names: ['A', 'B', 'C'], seed: 1, starterSeat: 0 }),
    });
    host.receiveAction(2, { kind: 'send-emoji', emoji: '👏' });
    expect(host.getView().publicState.emojiEvent).toEqual({ id: 1, seat: 2, emoji: '👏' });
    expect(host.getView().publicState.currentSeat).toBe(0);
  });

  it('rejects malformed emoji actions at the host boundary', () => {
    const host = createHostSession({
      names: ['A', 'B'],
      sendToSeat: () => undefined,
      initialState: createGame({ names: ['A', 'B'], seed: 1, starterSeat: 0 }),
    });
    host.receiveAction(1, { kind: 'send-emoji', emoji: 'x'.repeat(9) });
    expect(host.getView().publicState.emojiEvent).toBeNull();
  });
});
