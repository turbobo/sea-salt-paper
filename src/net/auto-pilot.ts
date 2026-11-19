import { getLegalActions } from '../core/engine';
import type { Action, GameState } from '../core/types';

/** 当前玩家离线超时后，房主自动代打前等待的时长。 */
export const AUTO_PILOT_TIMEOUT_MS = 90_000;

/** 同一离线玩家仍持有回合时，后续代打步骤之间的间隔。 */
export const AUTO_PILOT_STEP_DELAY_MS = 1_500;

/** 单次代打循环的动作数上限，防止异常状态导致死循环。 */
export const AUTO_PILOT_MAX_STEPS = 12;

export function getAutoAction(state: GameState): Action | null {
  const legal = getLegalActions(state, state.currentSeat);
  if (legal.includes('confirm-starter')) {
    return { kind: 'confirm-starter' };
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
    return { kind: 'crab-open', pile: state.discards[0].length > 0 ? 0 : 1 };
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
  return null;
}

/** 回合是否需要等待玩家操作（无合法动作即视为已结束）。 */
export function needsAutoPilot(state: GameState): boolean {
  const player = state.players[state.currentSeat];
  if (!player || player.connected) {
    return false;
  }
  if (state.phase === 'game-over' || state.phase === 'round-end' || state.roundResult) {
    return false;
  }
  return getLegalActions(state, state.currentSeat).length > 0;
}
