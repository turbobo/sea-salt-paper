import { createGame, reduce } from '../core/engine';
import type { Action, GameState, PrivateState, PublicState } from '../core/types';
import { toPrivateState, toPublicState } from './protocol';
import type { GameRelay } from './lan-protocol';
import type { GameSession, GameView } from './game-session';

export interface LanHostSession extends GameSession {
  receiveAction(action: Action): void;
}

export function createLanHostSession(options: {
  names: string[];
  sendToSeat: (seat: number, data: GameRelay) => void;
}): LanHostSession {
  let state = createGame({ names: options.names, seed: Date.now() });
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
      state = createGame({ names: options.names, seed: Date.now() });
      publish();
    },
    receiveAction(action: Action) {
      const result = reduce(state, action);
      if (result.error) {
        return;
      }
      state = result.state;
      publish();
    },
  };
}

export interface LanGuestSession extends GameSession {
  applyView(publicState: PublicState, privateState: PrivateState): void;
}

export function createLanGuestSession(options: {
  initialView: GameView;
  sendAction: (action: Action) => void;
}): LanGuestSession {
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