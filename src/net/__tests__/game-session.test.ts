import { describe, expect, it, vi } from 'vitest';
import { CARDS } from '../../core/cards';
import { createGame, reduce } from '../../core/engine';
import type { Action } from '../../core/types';
import { createHotseatSession } from '../game-session';
import { createGuestSession, createHostSession } from '../session-adapters';

describe('game sessions', () => {
  it('hotseat session exposes a view and advances', () => {
    const session = createHotseatSession(['A', 'B', 'C']);
    const before = session.getView();
    expect(before.publicState.players).toHaveLength(3);
    expect(before.privateState.seat).toBe(before.publicState.currentSeat);
    expect(session.requiresHandoff).toBe(true);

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
    const host = createHostSession({
      names: ['A', 'B', 'C'],
      sendToSeat: (seat, data) => {
        sends.push({ seat, data });
      },
      initialState: createGame({ names: ['A', 'B', 'C'], seed: 1, starterSeat: 0 }),
    });
    expect(sends.map((item) => item.seat).sort()).toEqual([1, 2]);

    sends.length = 0;
    expect(host.dispatch({ kind: 'confirm-starter' }).error).toBeUndefined();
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
    host.receiveAction(0, { kind: 'choose-keep', cardId: choice.cardId, pile: 0 });
    expect(host.getView().publicState.phase).toBe('turn-action');
  });

  it('ignores actions from the wrong seat or with malformed payloads', () => {
    const sends: unknown[] = [];
    const host = createHostSession({
      names: ['A', 'B'],
      sendToSeat: (_seat, data) => {
        sends.push(data);
      },
      initialState: createGame({ names: ['A', 'B'], seed: 1, starterSeat: 0 }),
    });
    sends.length = 0;

    host.receiveAction(1, { kind: 'draw-deck' });
    expect(host.getView().publicState.phase).toBe('turn-draw');
    expect(sends).toHaveLength(0);

    host.receiveAction(0, { kind: 'take-discard', pile: 9 } as unknown as Action);
    expect(host.getView().publicState.phase).toBe('turn-draw');

    host.receiveAction(0, { kind: 'confirm-starter' });
    host.receiveAction(0, { kind: 'draw-deck' });
    expect(host.getView().publicState.phase).toBe('turn-choice');
  });

  it('requires every seat to ready before the host advances the round', () => {
    const base = createGame({ names: ['A', 'B'], seed: 99 });
    const shells = CARDS.filter((card) => card.type === 'shell').slice(0, 5);
    const actionState = {
      ...base,
      phase: 'turn-action' as const,
      currentSeat: 0,
      players: base.players.map((player, index) =>
        index === 0 ? { ...player, hand: shells } : player,
      ),
    };
    const ended = reduce(actionState, { kind: 'declare', mode: 'stop' });
    expect(ended.state.phase).toBe('round-end');

    const host = createHostSession({
      names: ['A', 'B'],
      sendToSeat: () => undefined,
      initialState: ended.state,
    });
    expect(host.receiveAction(1, { kind: 'next-round' }).error).toBeTruthy();
    expect(host.getView().publicState.round).toBe(1);

    expect(host.receiveAction(1, { kind: 'ready', seat: 99 }).error).toBeUndefined();
    expect(host.getView().publicState.readySeats).toEqual([1]);
    expect(host.dispatch({ kind: 'ready', seat: 0 }).error).toBeUndefined();
    expect(host.getView().publicState.readySeats).toEqual([1, 0]);
    expect(host.dispatch({ kind: 'next-round' }).error).toBeUndefined();
    expect(host.getView().publicState.round).toBe(2);
  });

  it('guest session stores views and forwards actions', () => {
    const sent: unknown[] = [];
    const host = createHostSession({ names: ['A', 'B'], sendToSeat: () => undefined });
    const guest = createGuestSession({
      initialView: host.getView(),
      sendAction: (action) => {
        sent.push(action);
      },
    });
    expect(guest.getView().publicState.players).toHaveLength(2);
    expect(guest.isHost).toBe(false);
    expect(guest.restart).toBeUndefined();
    guest.dispatch({ kind: 'end-turn' });
    expect(sent).toHaveLength(1);
  });

  it('host session exposes per-seat private views', () => {
    const host = createHostSession({ names: ['A', 'B'], sendToSeat: () => undefined });
    expect(host.getSeatView(0)?.privateState.seat).toBe(0);
    expect(host.getSeatView(1)?.privateState.seat).toBe(1);
    expect(host.getSeatView(9)).toBeNull();
  });

  it('host session exports and restores game state', () => {
    const host = createHostSession({
      names: ['A', 'B'],
      sendToSeat: () => undefined,
      initialState: createGame({ names: ['A', 'B'], seed: 1, starterSeat: 0 }),
    });
    host.dispatch({ kind: 'confirm-starter' });
    host.dispatch({ kind: 'draw-deck' });
    const saved = host.exportState();
    expect(saved.phase).toBe('turn-choice');

    const restored = createHostSession({
      names: ['A', 'B'],
      sendToSeat: () => undefined,
      initialState: saved,
    });
    expect(restored.getView().publicState.phase).toBe('turn-choice');
    expect(restored.getView().privateState.drawnChoices).toHaveLength(2);
  });

  it('host session publishes seat connection changes', () => {
    const sends: unknown[] = [];
    const host = createHostSession({
      names: ['A', 'B'],
      sendToSeat: (_seat, data) => {
        sends.push(data);
      },
    });
    host.setConnected(1, false);
    expect(host.getView().publicState.players[1]?.connected).toBe(false);
    expect(sends.some((data) => {
      if (typeof data !== 'object' || data === null) {
        return false;
      }
      const publicState = (data as { publicState?: { players?: Array<{ connected: boolean }> } })
        .publicState;
      return publicState?.players?.[1]?.connected === false;
    })).toBe(true);
  });

  it('auto-readies an offline player five seconds after round end', () => {
    const base = createGame({ names: ['A', 'B'], seed: 99 });
    const shells = CARDS.filter((card) => card.type === 'shell').slice(0, 5);
    const ended = reduce(
      {
        ...base,
        phase: 'turn-action' as const,
        currentSeat: 0,
        players: base.players.map((player, index) =>
          index === 0 ? { ...player, hand: shells } : player,
        ),
      },
      { kind: 'declare', mode: 'stop' },
    );
    vi.useFakeTimers();
    try {
      const host = createHostSession({
        names: ['A', 'B'],
        sendToSeat: () => undefined,
        initialState: ended.state,
      });
      host.setConnected(1, false);
      vi.advanceTimersByTime(5_000);
      expect(host.getView().publicState.readySeats).toEqual([1]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('hotseat restart rebuilds the game', () => {
    const session = createHotseatSession(['A', 'B']);
    session.dispatch({ kind: 'draw-deck' });
    expect(session.getView().publicState.phase).toBe('turn-choice');
    session.restart?.();
    expect(session.getView().publicState.phase).toBe('turn-draw');
  });
});