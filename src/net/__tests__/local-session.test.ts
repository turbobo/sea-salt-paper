import { describe, expect, it } from 'vitest';
import { createGame } from '../../core/engine';
import { createLocalSession } from '../local-session';

describe('local session', () => {
  it('dispatches valid actions and notifies subscribers', () => {
    const session = createLocalSession(createGame({ names: ['A', 'B'], seed: 42 }));
    let notified = 0;
    const unsubscribe = session.subscribe(() => {
      notified += 1;
    });
    const before = session.getState();
    const result = session.dispatch({ kind: 'draw-deck' });
    expect(result.error).toBeUndefined();
    expect(notified).toBe(1);
    expect(session.getState()).not.toBe(before);
    expect(session.getState().phase).toBe('turn-choice');
    unsubscribe();
  });

  it('returns errors without mutating state', () => {
    const session = createLocalSession(createGame({ names: ['A', 'B'], seed: 43 }));
    const before = session.getState();
    const result = session.dispatch({ kind: 'declare', mode: 'stop' });
    expect(result.error).toBeTruthy();
    expect(session.getState()).toBe(before);
  });

  it('runs a full hotseat round loop across three players', () => {
    const session = createLocalSession(
      createGame({ names: ['A', 'B', 'C'], seed: 44 }),
    );
    expect(session.getState().players).toHaveLength(3);

    for (let turn = 0; turn < 3; turn += 1) {
      expect(session.getState().currentSeat).toBe(turn % 3);
      const draw = session.dispatch({ kind: 'draw-deck' });
      expect(draw.error).toBeUndefined();
      const choices = session.getState().drawnChoices ?? [];
      const keep = choices[0];
      expect(keep).toBeTruthy();
      if (!keep) {
        return;
      }
      const kept = session.dispatch({
        kind: 'choose-keep',
        cardId: keep.cardId,
        pile: 0,
      });
      expect(kept.error).toBeUndefined();
      const ended = session.dispatch({ kind: 'end-turn' });
      expect(ended.error).toBeUndefined();
    }

    expect(session.getState().currentSeat).toBe(0);
    expect(session.getState().round).toBe(1);
  });

  it('keeps hands private through the session state', () => {
    const session = createLocalSession(createGame({ names: ['A', 'B'], seed: 45 }));
    const draw = session.dispatch({ kind: 'draw-deck' });
    expect(draw.error).toBeUndefined();
    const choices = session.getState().drawnChoices ?? [];
    const keep = choices[0];
    expect(keep).toBeTruthy();
    if (!keep) {
      return;
    }
    session.dispatch({ kind: 'choose-keep', cardId: keep.cardId, pile: 0 });
    const state = session.getState();
    expect(state.players[0]?.hand).toHaveLength(1);
    expect(state.players[1]?.hand).toHaveLength(0);
  });
});