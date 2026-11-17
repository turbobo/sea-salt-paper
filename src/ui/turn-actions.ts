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

export function isNextSeat(playersLength: number, currentSeat: number, seat: number): boolean {
  if (playersLength <= 1) {
    return false;
  }
  return (currentSeat + 1) % playersLength === seat;
}

export function getStampCopy(
  players: readonly { name: string }[],
  currentSeat: number,
  viewSeat: number,
): { main: string; sub: string } {
  if (currentSeat === viewSeat) {
    return { main: '轮到你了', sub: 'YOUR TURN' };
  }
  return { main: `轮到 ${players[currentSeat]?.name ?? '玩家'}`, sub: 'NEW TURN' };
}

export function getWaitingHint(
  players: readonly { name: string }[],
  currentSeat: number,
  viewSeat: number,
  phase: string,
): string {
  if (phase === 'round-end' || phase === 'game-over') {
    return '查看结算结果';
  }
  const name = players[currentSeat]?.name ?? '玩家';
  if (players.length > 1 && (currentSeat + 1) % players.length === viewSeat) {
    return `等待 ${name} 操作…（下一个轮到你）`;
  }
  return `等待 ${name} 操作…`;
}
