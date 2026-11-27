import { getLegalActions } from '../core/engine';
import type { Action, GameState } from '../core/types';

/** 当前玩家离线超时后，房主自动代打前等待的时长。 */
export const AUTO_PILOT_TIMEOUT_MS = 90_000;

/** 同一离线玩家仍持有回合时，后续代打步骤之间的间隔。 */
export const AUTO_PILOT_STEP_DELAY_MS = 1_500;

/** 单次代打循环的动作数上限，防止异常状态导致死循环。 */
export const AUTO_PILOT_MAX_STEPS = 12;

export function getAutoPilotSeat(state: GameState): number {
  if (state.phase === 'pending-steal' && state.pendingSteal) {
    return state.pendingSteal.stage === 'arrange'
      ? state.pendingSteal.victimSeat
      : state.pendingSteal.thiefSeat;
  }
  return state.phase === 'round-end' && state.pepper?.pendingChoice
    ? state.pepper.pendingChoice.seat
    : state.currentSeat;
}

export function getStealTimeoutAction(state: GameState): Action | null {
  const pending = state.pendingSteal;
  if (!pending) {
    return null;
  }
  if (pending.stage === 'arrange') {
    return {
      kind: 'steal-ready',
      seat: pending.victimSeat,
      order: [...pending.order],
    };
  }
  const slot =
    pending.selectedSlot ??
    Math.floor(Math.random() * Math.max(1, pending.order.length));
  return { kind: 'steal-confirm', seat: pending.thiefSeat, slot };
}

export function getAutoAction(state: GameState): Action | null {
  const autopilotSeat = getAutoPilotSeat(state);
  const legal = getLegalActions(state, autopilotSeat);
  if (legal.includes('confirm-starter')) {
    return { kind: 'confirm-starter' };
  }
  if (state.pendingSteal) {
    const pending = state.pendingSteal;
    if (pending.stage === 'arrange' && legal.includes('steal-ready')) {
      return { kind: 'steal-ready', seat: pending.victimSeat, order: [...pending.order] };
    }
    if (pending.stage === 'choose') {
      const slot =
        pending.selectedSlot ??
        Math.floor(Math.random() * Math.max(1, pending.order.length));
      return { kind: 'steal-confirm', seat: pending.thiefSeat, slot };
    }
  }
  if (legal.includes('pepper-keep') && state.pepper?.pendingChoice?.options[0]) {
    return { kind: 'pepper-keep', eventId: state.pepper.pendingChoice.options[0] };
  }
  if (legal.includes('take-discard')) {
    if (state.discards[0].length > 0) {
      return { kind: 'take-discard', pile: 0 };
    }
    if (state.discards[1].length > 0) {
      return { kind: 'take-discard', pile: 1 };
    }
  }
  if (legal.includes('draw-deck')) {
    return { kind: 'draw-deck' };
  }
  if (legal.includes('choose-keep')) {
    const keep = state.drawnChoices?.[0];
    if (!keep) {
      return null;
    }
    const emptyZero = state.discards[0].length === 0;
    const emptyOne = state.discards[1].length === 0;
    const pile: 0 | 1 = emptyZero && !emptyOne ? 0 : emptyOne && !emptyZero ? 1 : 0;
    return { kind: 'choose-keep', cardId: keep.cardId, pile };
  }
  if (legal.includes('end-turn')) {
    return { kind: 'end-turn' };
  }
  if (legal.includes('crab-open')) {
    // 两堆皆空时引擎会把翻堆解析回行动阶段，选 0 也能推进回合。
    const pending = state.pendingCrab;
    const emptyZero = state.discards[0].length === 0;
    const emptyOne = state.discards[1].length === 0;
    const pile: 0 | 1 =
      pending?.bothPiles && pending.firstPile === 0
        ? 1
        : pending?.bothPiles && pending.firstPile === 1
          ? 0
          : emptyZero && !emptyOne
            ? 1
            : 0;
    return { kind: 'crab-open', pile };
  }
  if (legal.includes('crab-pick')) {
    const pileIndex = state.pendingCrab?.pileIndex;
    if (pileIndex !== null && pileIndex !== undefined) {
      const top = state.discards[pileIndex][state.discards[pileIndex].length - 1];
      if (top) {
        return { kind: 'crab-pick', cardId: top.cardId };
      }
    }
  }
  if (legal.includes('lobster-pick') && state.pendingLobster?.options[0]) {
    return { kind: 'lobster-pick', cardId: state.pendingLobster.options[0].cardId };
  }
  if (legal.includes('rodeo-swap')) {
    const rodeo = state.pendingRodeo;
    const ownCard = state.players[autopilotSeat]?.hand[0];
    const targetCard = rodeo?.targetHand?.[0];
    if (ownCard && targetCard) {
      return {
        kind: 'rodeo-swap',
        cardId: ownCard.cardId,
        targetCardId: targetCard.cardId,
      };
    }
  }
  if (legal.includes('rodeo-steal')) {
    return { kind: 'rodeo-steal', groupIndex: 0 };
  }
  if (legal.includes('angelfish-take')) {
    return {
      kind: 'angelfish-take',
      pile: state.discards[0].length > 0 ? 0 : 1,
    };
  }
  return null;
}

/** 回合是否需要等待玩家操作（无合法动作即视为已结束）。 */
export function needsAutoPilot(state: GameState): boolean {
  const autopilotSeat = getAutoPilotSeat(state);
  const player = state.players[autopilotSeat];
  if (!player || player.connected) {
    return false;
  }
  if (state.phase === 'game-over') {
    return false;
  }
  if (state.phase === 'round-end') {
    if (!state.pepper?.pendingChoice) {
      return false;
    }
  } else if (state.roundResult) {
    return false;
  }
  return getLegalActions(state, autopilotSeat).length > 0;
}
