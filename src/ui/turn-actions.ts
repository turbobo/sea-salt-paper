import type { DeclareMode, Phase } from '../core/types';

export function needsEndTurnConfirmation(
  phase: Phase,
  hasPlayableDuo: boolean,
  canDeclare: boolean,
): boolean {
  return phase === 'turn-action' && (hasPlayableDuo || canDeclare);
}

export function getLastChanceRemaining(
  declaredMode: DeclareMode | null | undefined,
  pendingSeats: readonly number[],
  phase: Phase,
): number {
  if (declaredMode !== 'last-chance' || phase === 'round-end' || phase === 'game-over') {
    return 0;
  }
  return pendingSeats.length;
}
