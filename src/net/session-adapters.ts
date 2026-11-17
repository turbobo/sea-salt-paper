import { isValidAction } from '../core/action-validation';
import { createGame, getLegalActions, reduce } from '../core/engine';
import { rollStarterSeat } from '../core/starter';
import type { Action, GameState, PrivateState, PublicState } from '../core/types';
import {
  AUTO_PILOT_MAX_STEPS,
  AUTO_PILOT_STEP_DELAY_MS,
  AUTO_PILOT_TIMEOUT_MS,
  getAutoAction,
  needsAutoPilot,
} from './auto-pilot';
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
    : (() => {
        const seed = Date.now();
        return createGame({
          names: options.names,
          seed,
          starterSeat: rollStarterSeat(options.names.length, seed),
        });
      })();
  let view = buildView(state, 0);
  const listeners = new Set<() => void>();
  let autoTimer: ReturnType<typeof setTimeout> | null = null;
  let autoSeat: number | null = null;

  function clearAutoTimer(): void {
    if (autoTimer !== null) {
      clearTimeout(autoTimer);
      autoTimer = null;
    }
  }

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

  function runAutoPilot(seat: number): void {
    autoTimer = null;
    autoSeat = null;
    const log = state.eventLog ?? [];
    const entryId = log.length > 0 ? (log[log.length - 1]?.id ?? 0) + 1 : 1;
    state = {
      ...state,
      autoPlay: { id: (state.autoPlay?.id ?? 0) + 1, seat },
      eventLog: [
        ...log,
        { id: entryId, round: state.round, kind: 'auto-play' as const, seat },
      ].slice(-200),
    };
    let steps = 0;
    while (steps < AUTO_PILOT_MAX_STEPS && state.currentSeat === seat && needsAutoPilot(state)) {
      steps += 1;
      const action = getAutoAction(state);
      if (!action) {
        break;
      }
      const result = reduce(state, action);
      if (result.error) {
        break;
      }
      state = result.state;
      publish();
    }
    if (state.currentSeat === seat && needsAutoPilot(state)) {
      autoSeat = seat;
      autoTimer = setTimeout(() => runAutoPilot(seat), AUTO_PILOT_STEP_DELAY_MS);
      return;
    }
    syncAutoTimer();
  }

  function syncAutoTimer(): void {
    if (!needsAutoPilot(state)) {
      clearAutoTimer();
      autoSeat = null;
      return;
    }
    const seat = state.currentSeat;
    if (autoSeat === seat && autoTimer !== null) {
      return;
    }
    clearAutoTimer();
    autoSeat = seat;
    autoTimer = setTimeout(() => runAutoPilot(seat), AUTO_PILOT_TIMEOUT_MS);
  }

  publish();
  syncAutoTimer();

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
      if (action.kind === 'send-emoji') {
        if (!isValidAction(action) || state.phase === 'game-over') {
          return { error: 'invalid action' };
        }
        state = {
          ...state,
          emojiEvent: {
            id: (state.emojiEvent?.id ?? 0) + 1,
            seat: 0,
            emoji: action.emoji,
          },
        };
        publish();
        return {};
      }
      const result = reduce(state, action);
      if (result.error) {
        return { error: result.error };
      }
      state = result.state;
      publish();
      syncAutoTimer();
      return {};
    },
    restart() {
      const connections = state.players.map((player) => player.connected);
      const seed = Date.now();
      state = createGame({
        names: options.names,
        seed,
        starterSeat: rollStarterSeat(options.names.length, seed),
      });
      state = {
        ...state,
        players: state.players.map((player, index) => ({
          ...player,
          connected: connections[index] ?? true,
        })),
      };
      publish();
      syncAutoTimer();
    },
    receiveAction(seat: number, action: Action) {
      if (!state.players[seat] || !isValidAction(action)) {
        return;
      }
      if (action.kind === 'send-emoji') {
        if (state.phase === 'game-over') {
          return;
        }
        state = {
          ...state,
          emojiEvent: {
            id: (state.emojiEvent?.id ?? 0) + 1,
            seat,
            emoji: action.emoji,
          },
        };
        publish();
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
      syncAutoTimer();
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
      syncAutoTimer();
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