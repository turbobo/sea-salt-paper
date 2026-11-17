import type { PublicPlayer } from '../core/types';

export function getStealTargets(
  players: readonly PublicPlayer[],
  selfSeat: number,
): PublicPlayer[] {
  return players.filter(
    (player) => player.seat !== selfSeat && player.handCount > 0 && !player.protected,
  );
}
