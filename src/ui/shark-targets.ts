import type { PublicPlayer } from '../core/types';

export function getStealTargets(
  players: readonly PublicPlayer[],
  selfSeat: number,
): PublicPlayer[] {
  return players.filter(
    (player) =>
      player.seat !== selfSeat &&
      player.handCount > 0 &&
      !player.protected &&
      // 已摊牌的玩家（如 LAST CHANCE 宣言者）不能再被偷
      player.revealedHand === null,
  );
}
