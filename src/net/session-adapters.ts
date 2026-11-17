import { isValidAction } from '../core/action-validation';
import { createGame, getLegalActions, reduce } from '../core/engine';
import type { Action, GameState, PrivateState, PublicState } from '../core/types';
import { toPrivateState, toPublicState } from './protocol';
import type { GameRelay } from './lan-protocol';
import type { GameSession, GameView } from './game-session';

export interface HostSession extends GameSession {
  receiveAction(seat: number, action: Action): void;
  getSeatView(seat: number): GameView | null;
  exportState(): GameState;
  setConnected(seat: number, connected: boolean): void;
}

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

export function createHostSession(options: {
  names: string[];
  sendToSeat: (seat: number, data: GameRelay) => void;
  initialState?: GameState;
}): HostSession {
  let state = options.initialState
    ? cloneState(options.initialState)
    : createGame({ names: options.names, seed: Date.now() });
  let view = buildView(state, 0);
  const listeners = new Set<() => void>();

  function buildView(current: GameState, seat: number): GameView {
    return {
      publicState: toPublicState(current),
      privateState: toPrivateState(current, seat),
    };
  }

  function publish(): void {
    view = buildView(state, 0);
    for (const listener of listeners) {
      listener();
    }
    const publicState = toPublicState(state);
    for (let seat = 1; seat < state.players.length; seat += 1) {
      options.sendToSeat(seat, {
        kind: 'view',
        publicState,
        privateState: toPrivateState(state, seat),
      });
    }
  }

  publish();

  return {
    isHost: true,
    getView: () => view,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispatch(action: Action) {
      const result = reduce(state, action);
      if (result.error) {
        return { error: result.error };
      }
      state = result.state;
      publish();
      return {};
    },
    restart() {
      const connections = state.players.map((player) => player.connected);
      state = createGame({ names: options.names, seed: Date.now() });
      state = {
        ...state,
        players: state.players.map((player, index) => ({
          ...player,
          connected: connections[index] ?? true,
        })),
      };
      publish();
    },
    receiveAction(seat: number, action: Action) {
      if (!state.players[seat] || !isValidAction(action)) {
        return;
      }
      if (!getLegalActions(state, seat).includes(action.kind)) {
        return;
      }
      const result = reduce(state, action);
      if (result.error) {
        return;
      }
      state = result.state;
      publish();
    },
    getSeatView(seat: number): GameView | null {
      if (!state.players[seat]) {
        return null;
      }
      return buildView(state, seat);
    },
    exportState(): GameState {
      return cloneState(state);
    },
    setConnected(seat: number, connected: boolean) {
      const player = state.players[seat];
      if (!player || player.connected === connected) {
        return;
      }
      state = {
        ...state,
        players: state.players.map((item, index) =>
          index === seat ? { ...item, connected } : item,
        ),
      };
      publish();
    },
  };
}

export interface GuestSession extends GameSession {
  applyView(publicState: PublicState, privateState: PrivateState): void;
}

export function createGuestSession(options: {
  initialView: GameView;
  sendAction: (action: Action) => void;
}): GuestSession {
  let view = options.initialView;
  const listeners = new Set<() => void>();

  return {
    isHost: false,
    getView: () => view,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispatch(action: Action) {
      options.sendAction(action);
      return {};
    },
    applyView(publicState: PublicState, privateState: PrivateState) {
      view = { publicState, privateState };
      for (const listener of listeners) {
        listener();
      }
    },
  };
}