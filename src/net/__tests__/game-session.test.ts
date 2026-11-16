import { describe, expect, it } from 'vitest';
import { createHotseatSession } from '../game-session';
import { createLanGuestSession, createLanHostSession } from '../lan-session';

describe('game sessions', () => {
  it('hotseat session exposes a view and advances', () => {
    const session = createHotseatSession(['A', 'B', 'C']);
    const before = session.getView();
    expect(before.publicState.players).toHaveLength(3);
    expect(before.privateState.seat).toBe(0);

    let notified = 0;
    const unsubscribe = session.subscribe(() => {
      notified += 1;
    });
    const result = session.dispatch({ kind: 'draw-deck' });
    expect(result.error).toBeUndefined();
    expect(notified).toBe(1);
    expect(session.getView().publicState.phase).toBe('turn-choice');
    unsubscribe();
  });

  it('host session broadcasts private views and applies guest actions', () => {
    const sends: Array<{ seat: number; data: unknown }> = [];
    const host = createLanHostSession({
      names: ['A', 'B', 'C'],
      sendToSeat: (seat, data) => {
        sends.push({ seat, data });
      },
    });
    expect(sends.map((item) => item.seat).sort()).toEqual([1, 2]);

    sends.length = 0;
    const result = host.dispatch({ kind: 'draw-deck' });
    expect(result.error).toBeUndefined();
    expect(sends.map((item) => item.seat).sort()).toEqual([1, 2]);
    expect(host.getView().publicState.phase).toBe('turn-choice');

    const choice = host.getView().privateState.drawnChoices?.[0];
    expect(choice).toBeTruthy();
    if (!choice) {
      return;
    }
    host.receiveAction({ kind: 'choose-keep', cardId: choice.cardId, pile: 0 });
    expect(host.getView().publicState.phase).toBe('turn-action');
  });

  it('guest session stores views and forwards actions', () => {
    const sent: unknown[] = [];
    const host = createLanHostSession({ names: ['A', 'B'], sendToSeat: () => undefined });
    const guest = createLanGuestSession({
      initialView: host.getView(),
      sendAction: (action) => {
        sent.push(action);
      },
    });
    expect(guest.getView().publicState.players).toHaveLength(2);
    expect(guest.isHost).toBe(false);
    guest.dispatch({ kind: 'end-turn' });
    expect(sent).toHaveLength(1);
  });

  it('hotseat restart rebuilds the game', () => {
    const session = createHotseatSession(['A', 'B']);
    session.dispatch({ kind: 'draw-deck' });
    expect(session.getView().publicState.phase).toBe('turn-choice');
    session.restart?.();
    expect(session.getView().publicState.phase).toBe('turn-draw');
  });
});