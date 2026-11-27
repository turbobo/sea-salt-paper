import { createGame, reduce } from '../core/engine';
import { rollStarterSeat } from '../core/starter';
import type { GameRules } from '../core/cards';
import type { Action, GameState, PrivateState, PublicState } from '../core/types';
import { toPrivateState, toPublicState } from './protocol';

export interface LocalViewMeta {
  botSeats: readonly number[];
  thinkingSeat: number | null;
}

export interface GameView {
  publicState: PublicState;
  privateState: PrivateState;
  rev?: number;
  epoch?: string;
  local?: LocalViewMeta;
}

export interface GameSession {
  readonly isHost: boolean;
  readonly requiresHandoff?: boolean;
  getView(): GameView;
  subscribe(listener: () => void): () => void;
  dispatch(action: Action): { error?: string };
  restart?(): void;
}

export function createHotseatSession(
  names: string[],
  options: { rules?: GameRules } = {},
): GameSession {
  const seed = Date.now();
  let state = createGame({
    names,
    seed,
    starterSeat: rollStarterSeat(names.length, seed),
    rules: options.rules,
  });
  let view = buildView(state);

  const listeners = new Set<() => void>();

  function buildView(current: GameState): GameView {
    return {
      publicState: toPublicState(current),
      privateState: toPrivateState(current, current.currentSeat),
    };
  }

  function publish(): void {
    view = buildView(state);
    for (const listener of listeners) {
      listener();
    }
  }

  return {
    isHost: true,
    requiresHandoff: true,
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
      const seed = Date.now();
      state = createGame({
        names,
        seed,
        starterSeat: rollStarterSeat(names.length, seed),
        rules: options.rules,
      });
      publish();
    },
  };
}