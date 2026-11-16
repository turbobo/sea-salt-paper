import { getTargetScore } from '../core/engine';

export interface GoalProgress {
  target: number;
  remaining: number;
  reached: boolean;
}

export function getGoalProgress(score: number, playerCount: number): GoalProgress {
  const target = getTargetScore(playerCount);
  return {
    target,
    remaining: Math.max(0, target - score),
    reached: score >= target,
  };
}

export function getNextStarterName(
  players: readonly { seat: number; name: string }[],
  enderSeat: number,
): string {
  if (players.length === 0) {
    return '';
  }
  const nextSeat = (enderSeat + 1) % players.length;
  return players.find((player) => player.seat === nextSeat)?.name ?? '';
}
