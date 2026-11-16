import type { Phase } from '../core/types';

export interface TurnSnapshot {
  active: boolean;
  seat: number;
  round: number;
  phase: Phase;
}

export type TurnNoticeMode = 'turn' | 'extra';

export function getTurnNotice(
  previous: TurnSnapshot | null,
  next: TurnSnapshot,
): TurnNoticeMode | null {
  if (!next.active || next.phase === 'round-end' || next.phase === 'game-over') {
    return null;
  }
  const entered =
    !previous ||
    !previous.active ||
    previous.seat !== next.seat ||
    previous.round !== next.round;
  if (entered) {
    return 'turn';
  }
  const extraTurn =
    previous.seat === next.seat &&
    previous.round === next.round &&
    previous.phase === 'turn-action' &&
    next.phase === 'turn-draw';
  return extraTurn ? 'extra' : null;
}