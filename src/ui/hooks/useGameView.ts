import { useSyncExternalStore } from 'react';
import type { GameSession, GameView } from '../../net/game-session';

export function useGameView(session: GameSession): GameView {
  return useSyncExternalStore(session.subscribe, session.getView, session.getView);
}