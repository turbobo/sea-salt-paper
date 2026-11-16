import { useState, useSyncExternalStore } from 'react';
import { createGame } from '../../core/engine';
import type { Action, GameState } from '../../core/types';
import { createLocalSession, type DispatchResult, type LocalSession } from '../../net/local-session';

export interface LocalGame {
  state: GameState;
  dispatch(action: Action): DispatchResult;
  newGame(): void;
}

export function useLocalGame(names: string[]): LocalGame {
  const [session, setSession] = useState<LocalSession>(() =>
    createLocalSession(createGame({ names, seed: Date.now() })),
  );
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);

  const newGame = () => {
    setSession(createLocalSession(createGame({ names, seed: Date.now() })));
  };

  return {
    state,
    dispatch: session.dispatch,
    newGame,
  };
}
