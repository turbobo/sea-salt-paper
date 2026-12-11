import { isValidAction } from '../core/action-validation';
import { createGame, getLegalActions, reduce } from '../core/engine';
import { createRng } from '../core/rng';
import { rollStarterSeat } from '../core/starter';
import type { Action, GameState } from '../core/types';
import type { GameRules } from '../core/cards';
import type { BotLevel } from '../bot/types';
import { chooseBotAction } from '../bot/policy';
import { buildBotObservation } from './bot-observation';
import { toPrivateState, toPublicState } from './protocol';
import type { GameSession, GameView } from './game-session';

export const SOLO_BOT_NAMES = ['阿福', '小美', '大壮'] as const;

export const SOLO_BOT_THINK_MS: Record<BotLevel, number> = {
  easy: 1_450,
  normal: 1_100,
  hard: 900,
};

export const SOLO_BOT_READY_MS = 450;

export interface SoloSessionOptions {
  humanName: string;
  botCount: number;
  level?: BotLevel;
  rules?: GameRules;
  seed?: number;
  starterSeat?: number;
  initialState?: GameState;
  botDelayMs?: number;
  readyDelayMs?: number;
  botRandom?: () => number;
}

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function createSoloGame(
  humanName: string,
  botCount: number,
  seed: number,
  starterSeat?: number,
  rules?: GameRules,
): GameState {
  const botNames = SOLO_BOT_NAMES.slice(0, Math.max(1, Math.min(3, botCount))).map(
    (name) => (name === humanName ? `${name}·电脑` : name),
  );
  const names = [humanName, ...botNames];
  return createGame({
    names,
    seed,
    starterSeat: starterSeat ?? rollStarterSeat(names.length, seed),
    rules,
  });
}

export function createSoloSession(options: SoloSessionOptions): GameSession {
  const humanSeat = 0;
  const level = options.level ?? 'normal';
  const seed = options.seed ?? Date.now();
  let state = options.initialState
    ? cloneState(options.initialState)
    : createSoloGame(options.humanName, options.botCount, seed, options.starterSeat, options.rules);

  const botSeats = new Set(
    state.players.map((player) => player.seat).filter((seat) => seat !== humanSeat),
  );
  const botRng = createRng(seed ^ 0x9e3779b9).rng;
  const botRandom = options.botRandom ?? (() => botRng.next());
  const botDelay = options.botDelayMs ?? SOLO_BOT_THINK_MS[level];
  const readyDelay = options.readyDelayMs ?? SOLO_BOT_READY_MS;

  let view = buildView(state);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let subscribers = 0;
  const listeners = new Set<() => void>();

  function isBotSeat(seat: number): boolean {
    return botSeats.has(seat);
  }

  function hasBotTurn(current: GameState): boolean {
    return (
      current.phase !== 'game-over' &&
      current.phase !== 'round-end' &&
      isBotSeat(current.currentSeat) &&
      getLegalActions(current, current.currentSeat).length > 0
    );
  }

  function buildView(current: GameState): GameView {
    return {
      publicState: toPublicState(current),
      privateState: toPrivateState(current, humanSeat),
      local: {
        botSeats: [...botSeats],
        thinkingSeat: hasBotTurn(current) ? current.currentSeat : null,
      },
    };
  }

  function publish(): void {
    view = buildView(state);
    for (const listener of listeners) {
      listener();
    }
  }

  function clearTimer(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function fallbackAction(current: GameState): Action | null {
    const legal = getLegalActions(current, current.currentSeat);
    if (legal.includes('confirm-starter')) {
      return { kind: 'confirm-starter' };
    }
    if (legal.includes('choose-keep')) {
      const card = current.drawnChoices?.[0];
      return card ? { kind: 'choose-keep', cardId: card.cardId, pile: 0 } : null;
    }
    if (legal.includes('crab-open')) {
      return {
        kind: 'crab-open',
        pile: current.discards[0].length > 0 ? 0 : 1,
      };
    }
    if (legal.includes('crab-pick')) {
      const pileIndex = current.pendingCrab?.pileIndex;
      if (pileIndex !== null && pileIndex !== undefined) {
        const top = current.discards[pileIndex][current.discards[pileIndex].length - 1];
        return top ? { kind: 'crab-pick', cardId: top.cardId } : null;
      }
      return null;
    }
    if (legal.includes('declare')) {
      return { kind: 'declare', mode: 'stop' };
    }
    if (legal.includes('end-turn')) {
      return { kind: 'end-turn' };
    }
    return null;
  }

  function runBotStep(): void {
    timer = null;
    if (subscribers === 0 || !hasBotTurn(state)) {
      return;
    }
    const seat = state.currentSeat;
    const observation = buildBotObservation(state, seat);
    let action = chooseBotAction(observation, level, botRandom);
    if (!action) {
      action = fallbackAction(state);
    }
    if (action) {
      const result = reduce(state, action);
      if (!result.error) {
        state = result.state;
        publish();
      } else {
        const fallback = fallbackAction(state);
        if (fallback && fallback.kind !== action.kind) {
          const retry = reduce(state, fallback);
          if (!retry.error) {
            state = retry.state;
            publish();
          }
        }
      }
    }
    scheduleAfterState();
  }

  function scheduleBotsReady(): void {
    clearTimer();
    if (state.phase !== 'round-end') {
      return;
    }
    const readySeats = new Set(state.readySeats ?? []);
    const pendingBots = [...botSeats].filter((seat) => !readySeats.has(seat));
    if (pendingBots.length === 0) {
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      const ready = new Set(state.readySeats ?? []);
      let changed = false;
      for (const seat of pendingBots) {
        const result = reduce(state, { kind: 'ready', seat });
        if (!result.error) {
          state = result.state;
          ready.add(seat);
          changed = true;
        }
      }
      if (changed) {
        publish();
      }
      scheduleBotsReady();
    }, readyDelay);
  }

  function scheduleAfterState(delay = botDelay): void {
    clearTimer();
    if (subscribers === 0) {
      return;
    }
    if (state.phase === 'round-end') {
      scheduleBotsReady();
      return;
    }
    if (!hasBotTurn(state)) {
      return;
    }
    timer = setTimeout(runBotStep, delay);
  }

  function normalizeHumanAction(action: Action): Action {
    if (action.kind === 'ready') {
      return { ...action, seat: humanSeat };
    }
    return action;
  }

  function applyAction(action: Action): { error?: string } {
    const result = reduce(state, normalizeHumanAction(action));
    if (result.error) {
      return { error: result.error };
    }
    state = result.state;
    publish();
    scheduleAfterState();
    return {};
  }

  function restart(): void {
    clearTimer();
    const nextSeed = Date.now();
    state = createSoloGame(options.humanName, options.botCount, nextSeed, undefined, options.rules);
    publish();
    scheduleAfterState();
  }

  return {
    isHost: true,
    requiresHandoff: false,
    getView: () => view,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      subscribers += 1;
      if (subscribers === 1) {
        scheduleAfterState();
      }
      return () => {
        listeners.delete(listener);
        subscribers = Math.max(0, subscribers - 1);
        if (subscribers === 0) {
          clearTimer();
        }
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
            seat: humanSeat,
            emoji: action.emoji,
          },
        };
        publish();
        return {};
      }

      if (state.phase === 'round-end') {
        if (action.kind === 'ready' || action.kind === 'next-round') {
          return applyAction(action);
        }
      }

      if (state.currentSeat !== humanSeat) {
        return { error: 'wait for your turn' };
      }
      return applyAction(action);
    },
    restart,
  };
}
