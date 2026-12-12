import { createGame, reduce } from '../core/engine';
import { rollStarterSeat } from '../core/starter';
import type { GameRules } from '../core/cards';
import type { Action, GameState, PrivateState, PublicState } from '../core/types';
import { toPrivateState, toPublicState } from './protocol';
import { getStealTimeoutAction } from './auto-pilot';

export interface LocalViewMeta {
  botSeats: readonly number[];
  thinkingSeat: number | null;
}

export interface GameView {
  publicState: PublicState;
  privateState: PrivateState;
  rev?: number;
  epoch?: string;
  turnId?: number;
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
  options: { rules?: GameRules; initialState?: GameState } = {},
): GameSession {
  const seed = Date.now();
  const configuredRules = options.initialState?.rules ?? options.rules;
  let state = options.initialState
    ? (JSON.parse(JSON.stringify(options.initialState)) as GameState)
    : createGame({
        names,
        seed,
        starterSeat: rollStarterSeat(names.length, seed),
        rules: configuredRules,
      });
  let view = buildView(state);
  let stealTimer: ReturnType<typeof setTimeout> | null = null;

  const listeners = new Set<() => void>();

  function viewSeatFor(current: GameState): number {
    if (current.pendingSteal) {
      return current.pendingSteal.stage === 'arrange'
        ? current.pendingSteal.victimSeat
        : current.pendingSteal.thiefSeat;
    }
    return current.currentSeat;
  }

  function buildView(current: GameState): GameView {
    return {
      publicState: toPublicState(current),
      privateState: toPrivateState(current, viewSeatFor(current)),
    };
  }

  function publish(): void {
    view = buildView(state);
    for (const listener of listeners) {
      listener();
    }
    syncStealTimer();
  }

  function clearStealTimer(): void {
    if (stealTimer !== null) {
      clearTimeout(stealTimer);
      stealTimer = null;
    }
  }

  function syncStealTimer(): void {
    clearStealTimer();
    const pending = state.pendingSteal;
    if (state.phase !== 'pending-steal' || !pending) {
      return;
    }
    const deadline = pending.deadlineAt;
    const delay = Math.max(0, deadline - Date.now());
    stealTimer = setTimeout(() => {
      stealTimer = null;
      const current = state.pendingSteal;
      if (
        state.phase !== 'pending-steal' ||
        !current ||
        current.deadlineAt !== deadline
      ) {
        syncStealTimer();
        return;
      }
      const action = getStealTimeoutAction(state);
      if (!action) {
        return;
      }
      const result = reduce(state, action);
      if (!result.error) {
        state = result.state;
        publish();
      } else {
        stealTimer = setTimeout(() => {
          stealTimer = null;
          syncStealTimer();
        }, 1000);
      }
    }, delay + 20);
  }

  syncStealTimer();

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
        rules: configuredRules,
      });
      publish();
    },
  };
}