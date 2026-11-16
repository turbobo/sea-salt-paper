import { reduce } from '../core/engine';
import type { Action, GameState } from '../core/types';

export interface DispatchResult {
  error?: string;
}

export interface LocalSession {
  getState(): GameState;
  dispatch(action: Action): DispatchResult;
  subscribe(listener: () => void): () => void;
}

export function createLocalSession(initial: GameState): LocalSession {
  let current = initial;
  const listeners = new Set<() => void>();

  return {
    getState: () => current,
    dispatch(action: Action): DispatchResult {
      const result = reduce(current, action);
      if (result.error) {
        return { error: result.error };
      }
      current = result.state;
      for (const listener of listeners) {
        listener();
      }
      return {};
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
