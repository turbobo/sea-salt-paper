import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../../core/engine';
import { AUTO_PILOT_TIMEOUT_MS } from '../auto-pilot';
import { createHostSession } from '../session-adapters';

describe('host auto pilot on disconnect timeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('auto-plays the simplest actions after the timeout and hands the turn over', () => {
    const base = createGame({ names: ['A', 'B', 'C'], seed: 42 });
    const initialState = {
      ...base,
      players: base.players.map((player, index) =>
        index === 0 ? { ...player, connected: false } : player,
      ),
    };
    const host = createHostSession({
      names: ['A', 'B', 'C'],
      sendToSeat: () => {},
      initialState,
    });
    expect(host.getView().publicState.phase).toBe('turn-draw');

    vi.advanceTimersByTime(AUTO_PILOT_TIMEOUT_MS);

    const state = host.exportState();
    expect(state.currentSeat).toBe(1);
    expect(state.phase).toBe('turn-draw');
    expect(state.players[0]?.hand.length).toBeGreaterThan(0);
    expect(state.autoPlay).toEqual({ id: 1, seat: 0 });
    expect(host.getView().publicState.autoPlay).toEqual({ id: 1, seat: 0 });
  });

  it('does nothing while connected and cancels the timer on reconnect', () => {
    const base = createGame({ names: ['A', 'B'], seed: 7 });
    const disconnected = {
      ...base,
      players: base.players.map((player, index) =>
        index === 0 ? { ...player, connected: false } : player,
      ),
    };
    const host = createHostSession({
      names: ['A', 'B'],
      sendToSeat: () => {},
      initialState: disconnected,
    });

    vi.advanceTimersByTime(AUTO_PILOT_TIMEOUT_MS / 2);
    host.setConnected(0, true);
    vi.advanceTimersByTime(AUTO_PILOT_TIMEOUT_MS);

    const state = host.exportState();
    expect(state.phase).toBe('turn-draw');
    expect(state.currentSeat).toBe(0);
    expect(state.autoPlay).toBeNull();
  });
});
