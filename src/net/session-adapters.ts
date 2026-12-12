import { isValidAction } from '../core/action-validation';
import type { GameRules } from '../core/cards';
import { createGame, getLegalActions, reduce } from '../core/engine';
import { rollStarterSeat } from '../core/starter';
import type {
  Action,
  GameLogEntry,
  GameState,
  PrivateState,
  PublicState,
} from '../core/types';
import {
  AUTO_PILOT_MAX_STEPS,
  AUTO_PILOT_STEP_DELAY_MS,
  AUTO_PILOT_TIMEOUT_MS,
  getAutoAction,
  getAutoPilotSeat,
  getStealTimeoutAction,
  needsAutoPilot,
} from './auto-pilot';
import { toPrivateState, toPublicState } from './protocol';
import type { GameRelay } from './lan-protocol';
import type { GameSession, GameView } from './game-session';
import { markNetLogIncident, netLog } from './net-log';

export interface HostSession extends GameSession {
  receiveAction(seat: number, action: Action): { error?: string };
  getSeatView(seat: number): GameView | null;
  exportState(): GameState;
  setConnected(seat: number, connected: boolean): void;
  dispose(): void;
}

export const READY_OFFLINE_MS = 5_000;

let hostSessionSeq = 0;

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

export function createHostSession(options: {
  names: string[];
  sendToSeat: (seat: number, data: GameRelay) => void;
  initialState?: GameState;
  rules?: GameRules;
  /** 在线房间的回合超时；超时后由房主强制代打，避免整桌无限等待。 */
  turnTimeoutMs?: number;
}): HostSession {
  let state = options.initialState
    ? cloneState(options.initialState)
    : (() => {
        const seed = Date.now();
        return createGame({
          names: options.names,
          seed,
          starterSeat: rollStarterSeat(options.names.length, seed),
          rules: options.rules,
        });
      })();
  const configuredRules = options.initialState?.rules ?? options.rules;
  const epoch = String(Date.now() * 1000 + (hostSessionSeq++ % 1000));
  let rev = 0;
  let turnId = 1;
  let view = buildView(state, 0);
  const listeners = new Set<() => void>();
  let autoTimer: ReturnType<typeof setTimeout> | null = null;
  let autoSeat: number | null = null;
  let readyTimer: ReturnType<typeof setTimeout> | null = null;
  let stealTimer: ReturnType<typeof setTimeout> | null = null;
  let turnTimer: ReturnType<typeof setTimeout> | null = null;

  function clearAutoTimer(): void {
    if (autoTimer !== null) {
      clearTimeout(autoTimer);
      autoTimer = null;
    }
  }

  function clearReadyTimer(): void {
    if (readyTimer !== null) {
      clearTimeout(readyTimer);
      readyTimer = null;
    }
  }

  function clearStealTimer(): void {
    if (stealTimer !== null) {
      clearTimeout(stealTimer);
      stealTimer = null;
    }
  }

  function clearTurnTimer(): void {
    if (turnTimer !== null) {
      clearTimeout(turnTimer);
      turnTimer = null;
    }
  }

  /**
   * 在线房间的回合兜底：当前行动座位在线但长时间没有推进时，由房主强制代打。
   * 掉线座位仍交给 auto-pilot 的离线流程，避免两套计时器互相抢动作。
   */
  function scheduleTurnTimer(): void {
    clearTurnTimer();
    const timeout = options.turnTimeoutMs ?? 0;
    if (
      timeout <= 0 ||
      state.phase === 'game-over' ||
      (state.phase === 'round-end' && !state.pepper?.pendingChoice)
    ) {
      return;
    }
    const seat = getAutoPilotSeat(state);
    const player = state.players[seat];
    if (!player || !player.connected) {
      return;
    }
    const expectedTurn = turnId;
    const expectedPhase = state.phase;
    turnTimer = setTimeout(() => {
      turnTimer = null;
      if (state.phase === 'game-over') {
        return;
      }
      if (turnId !== expectedTurn || state.phase !== expectedPhase) {
        scheduleTurnTimer();
        return;
      }
      netLog(
        'host',
        'turn:timeout',
        { seat, turnId, phase: state.phase, timeoutMs: timeout },
        'warn',
      );
      markNetLogIncident('turn-timeout', {
        seat,
        turnId,
        phase: state.phase,
        timeoutMs: timeout,
      });
      if (!getAutoAction(state)) {
        netLog(
          'host',
          'turn:stuck',
          { seat, turnId, phase: state.phase },
          'error',
        );
        markNetLogIncident('turn-stuck', {
          seat,
          turnId,
          phase: state.phase,
        });
        return;
      }
      runAutoPilot(seat, true);
    }, timeout);
  }

  function syncStealTimer(): void {
    clearStealTimer();
    const pending = state.pendingSteal;
    if (state.phase !== 'pending-steal' || !pending) {
      return;
    }
    const deadline = pending.deadlineAt;
    const schedule = () => {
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
        if (result.error) {
          stealTimer = setTimeout(() => {
            stealTimer = null;
            syncStealTimer();
          }, 1000);
          return;
        }
        state = result.state;
        turnId += 1;
        publish();
        syncAutoTimer();
        syncReadyTimer();
        syncStealTimer();
      }, delay + 20);
    };
    schedule();
  }

  function syncReadyTimer(): void {
    clearReadyTimer();
    if (state.phase !== 'round-end') {
      return;
    }
    const readySeats = state.readySeats ?? [];
    const hasOfflineWaiting = state.players.some(
      (player) => !player.connected && !readySeats.includes(player.seat),
    );
    if (!hasOfflineWaiting) {
      return;
    }
    readyTimer = setTimeout(() => {
      readyTimer = null;
      if (state.phase !== 'round-end') {
        return;
      }
      const pending = state.players
        .filter((player) => !player.connected && !(state.readySeats ?? []).includes(player.seat))
        .map((player) => player.seat);
      if (pending.length === 0) {
        return;
      }
      const nextReady = new Set(state.readySeats ?? []);
      for (const seat of pending) {
        nextReady.add(seat);
      }
      state = { ...state, readySeats: [...nextReady] };
      turnId += 1;
      publish();
      syncAutoTimer();
      syncReadyTimer();
    }, READY_OFFLINE_MS);
  }

  function buildView(current: GameState, seat: number): GameView {
    return {
      publicState: toPublicState(current),
      privateState: toPrivateState(current, seat),
      rev,
      epoch,
      turnId,
    };
  }

  function publish(): void {
    rev += 1;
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
        rev,
        epoch,
        turnId,
      });
    }
  }

  function runAutoPilot(seat: number, force = false): void {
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
    while (
      steps < AUTO_PILOT_MAX_STEPS &&
      getAutoPilotSeat(state) === seat &&
      (force || needsAutoPilot(state))
    ) {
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
      turnId += 1;
      publish();
    }
    if (
      getAutoPilotSeat(state) === seat &&
      (force || needsAutoPilot(state)) &&
      getAutoAction(state)
    ) {
      autoSeat = seat;
      autoTimer = setTimeout(
        () => runAutoPilot(seat, force),
        AUTO_PILOT_STEP_DELAY_MS,
      );
      return;
    }
    syncAutoTimer();
    syncReadyTimer();
    syncStealTimer();
  }

  function syncAutoTimer(): void {
    if (!needsAutoPilot(state)) {
      clearAutoTimer();
      autoSeat = null;
      scheduleTurnTimer();
      return;
    }
    const seat = getAutoPilotSeat(state);
    if (autoSeat === seat && autoTimer !== null) {
      scheduleTurnTimer();
      return;
    }
    clearAutoTimer();
    autoSeat = seat;
    autoTimer = setTimeout(() => runAutoPilot(seat), AUTO_PILOT_TIMEOUT_MS);
    scheduleTurnTimer();
  }

  publish();
  syncAutoTimer();
  syncReadyTimer();
  syncStealTimer();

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
      const normalized =
        action.kind === 'ready'
          ? { ...action, seat: 0 }
          : action.kind.startsWith('steal-')
            ? { ...action, seat: 0 }
            : action;
      const result = reduce(state, normalized);
      if (result.error) {
        return { error: result.error };
      }
      state = result.state;
      turnId += 1;
      publish();
      syncAutoTimer();
      syncReadyTimer();
      syncStealTimer();
      return {};
    },
    restart() {
      const connections = state.players.map((player) => player.connected);
      const seed = Date.now();
      state = createGame({
        names: options.names,
        seed,
        starterSeat: rollStarterSeat(options.names.length, seed),
        rules: configuredRules,
      });
      state = {
        ...state,
        players: state.players.map((player, index) => ({
          ...player,
          connected: connections[index] ?? true,
        })),
      };
      turnId += 1;
      publish();
      syncAutoTimer();
      syncReadyTimer();
      syncStealTimer();
    },
    receiveAction(seat: number, action: Action) {
      const normalized =
        action.kind === 'ready' || action.kind.startsWith('steal-')
          ? { ...action, seat }
          : action;
      if (!state.players[seat] || !isValidAction(normalized)) {
        return { error: 'invalid action' };
      }
      if (
        action.kind === 'pepper-keep' &&
        state.pepper?.pendingChoice?.seat !== seat
      ) {
        return { error: 'not your pepper event choice' };
      }
      if (action.kind === 'send-emoji') {
        if (state.phase === 'game-over') {
          return { error: 'game is over' };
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
        return {};
      }
      if (!getLegalActions(state, seat).includes(normalized.kind)) {
        return { error: 'action not allowed now' };
      }
      const result = reduce(state, normalized);
      if (result.error) {
        return { error: result.error };
      }
      state = result.state;
      turnId += 1;
      publish();
      syncAutoTimer();
      syncReadyTimer();
      syncStealTimer();
      return {};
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
      syncReadyTimer();
      syncStealTimer();
    },
    dispose() {
      clearAutoTimer();
      clearReadyTimer();
      clearStealTimer();
      clearTurnTimer();
      listeners.clear();
    },
  };
}

export interface GuestSession extends GameSession {
  applyView(
    publicState: PublicState,
    privateState: PrivateState,
    meta?: {
      rev?: number;
      epoch?: string;
      turnId?: number;
      mode?: 'update' | 'snapshot';
    },
  ): boolean;
}

const MAX_GUEST_LOG_ENTRIES = 200;

function mergeEventLog(previous: PublicState, next: PublicState): GameLogEntry[] {
  const appendOnly =
    previous.round === next.round &&
    next.eventLog.length > 0 &&
    (next.eventLog[next.eventLog.length - 1]?.id ?? 0) >=
      (previous.eventLog[previous.eventLog.length - 1]?.id ?? 0);
  if (!appendOnly || previous.eventLog.length === 0) {
    return next.eventLog;
  }
  const byId = new Map<number, GameLogEntry>();
  for (const entry of previous.eventLog) {
    byId.set(entry.id, entry);
  }
  for (const entry of next.eventLog) {
    byId.set(entry.id, entry);
  }
  return [...byId.values()]
    .sort((left, right) => left.id - right.id)
    .slice(-MAX_GUEST_LOG_ENTRIES);
}

export function createGuestSession(options: {
  initialView: GameView;
  sendAction: (action: Action) => void;
}): GuestSession {
  let view = options.initialView;
  let lastEpoch = options.initialView.epoch;
  let lastEpochValue = Number.isFinite(Number(lastEpoch))
    ? Number(lastEpoch)
    : undefined;
  let lastRev = options.initialView.rev ?? Number.NEGATIVE_INFINITY;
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
    applyView(
      publicState: PublicState,
      privateState: PrivateState,
      meta?: {
        rev?: number;
        epoch?: string;
        turnId?: number;
        mode?: 'update' | 'snapshot';
      },
    ) {
      const force = meta?.mode === 'snapshot';
      let epochChanged = false;
      if (meta?.epoch !== undefined) {
        const incomingValue = Number(meta.epoch);
        const hasIncomingValue = Number.isFinite(incomingValue);
        if (lastEpochValue !== undefined && hasIncomingValue) {
          if (incomingValue < lastEpochValue) {
            return false;
          }
          if (incomingValue > lastEpochValue) {
            lastEpochValue = incomingValue;
            lastEpoch = meta.epoch;
            lastRev = Number.NEGATIVE_INFINITY;
            epochChanged = true;
          }
        } else if (lastEpoch !== undefined && meta.epoch !== lastEpoch) {
          lastEpoch = meta.epoch;
          lastEpochValue = hasIncomingValue ? incomingValue : undefined;
          lastRev = Number.NEGATIVE_INFINITY;
          epochChanged = true;
        } else {
          lastEpoch = meta.epoch;
          if (hasIncomingValue) {
            lastEpochValue = incomingValue;
          }
        }
      }
      if (meta?.rev !== undefined) {
        if (!epochChanged && meta.rev < lastRev) {
          return false;
        }
        // 强制快照允许同版本覆盖，用于 ack 失败/同步请求后的 UI 恢复。
        if (!epochChanged && meta.rev === lastRev && !force) {
          return false;
        }
        lastRev = meta.rev;
      }
      const eventLog = mergeEventLog(view.publicState, publicState);
      view = {
        publicState:
          eventLog === publicState.eventLog
            ? publicState
            : { ...publicState, eventLog },
        privateState,
        rev: meta?.rev ?? view.rev,
        epoch: meta?.epoch ?? view.epoch,
        turnId: meta?.turnId ?? view.turnId,
      };
      for (const listener of listeners) {
        listener();
      }
      return true;
    },
  };
}