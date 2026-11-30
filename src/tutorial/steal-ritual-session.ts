import { reduce } from '../core/engine';
import type { Action, GameState } from '../core/types';
import type { GameSession, GameView } from '../net/game-session';
import { toPrivateState, toPublicState } from '../net/protocol';
import type { RitualReveal } from './steal-ritual-state';
import { buildRitualThiefState, buildRitualVictimState } from './steal-ritual-state';

export type RitualLessonRole = 'thief' | 'victim';

export function createRitualLessonSession(
  reveal: RitualReveal,
  role: RitualLessonRole,
): GameSession {
  let state: GameState =
    role === 'thief' ? buildRitualThiefState(reveal) : buildRitualVictimState(reveal);
  const botSeats = state.players.map((player) => player.seat).filter((seat) => seat !== 0);
  let subscribers = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let autoSealed = false;
  let autoPicked = false;
  let autoConfirmed = false;
  const listeners = new Set<() => void>();

  function buildView(): GameView {
    return {
      publicState: toPublicState(state),
      privateState: toPrivateState(state, 0),
      local: { botSeats, thinkingSeat: null },
    };
  }

  let view = buildView();

  function publish() {
    view = buildView();
    listeners.forEach((listener) => listener());
  }

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function apply(action: Action) {
    const result = reduce(state, action);
    if (result.error) {
      return { error: result.error };
    }
    state = result.state;
    publish();
    scheduleAuto();
    return {};
  }

  function scheduleAuto() {
    clearTimer();
    if (subscribers === 0) {
      return;
    }
    const pending = state.pendingSteal;
    if (!pending) {
      return;
    }
    if (role === 'thief' && pending.stage === 'arrange' && !autoSealed) {
      autoSealed = true;
      timer = setTimeout(() => {
        timer = null;
        apply({ kind: 'steal-ready', seat: pending.victimSeat, order: [...pending.order] });
      }, 850);
      return;
    }
    if (role === 'victim' && pending.stage === 'choose' && !autoPicked) {
      autoPicked = true;
      timer = setTimeout(() => {
        timer = null;
        apply({ kind: 'steal-pick', seat: pending.thiefSeat, slot: 1 });
      }, 700);
      return;
    }
    if (role === 'victim' && pending.stage === 'choose' && autoPicked && !autoConfirmed) {
      autoConfirmed = true;
      timer = setTimeout(() => {
        timer = null;
        apply({ kind: 'steal-confirm', seat: pending.thiefSeat, slot: 1 });
      }, 900);
    }
  }

  return {
    isHost: true,
    requiresHandoff: false,
    getView: () => view,
    subscribe(listener: () => void) {
      listeners.add(listener);
      subscribers += 1;
      if (subscribers === 1) {
        scheduleAuto();
      }
      return () => {
        listeners.delete(listener);
        subscribers = Math.max(0, subscribers - 1);
        if (subscribers === 0) {
          clearTimer();
        }
      };
    },
    dispatch: apply,
  };
}
