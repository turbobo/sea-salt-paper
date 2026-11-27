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
      (player.coralShells ?? 0) === 0 &&
      // 已摊牌的玩家（如 LAST CHANCE 宣言者）不能再被偷
      player.revealedHand === null,
  );
}

export function hasTablePair(player: PublicPlayer): boolean {
  const groups = player.tableGroups;
  if (groups && groups.length > 0) {
    return groups.some((group) => group.length === 2);
  }
  return player.table.length >= 2;
}

export function getPairStealTargets(
  players: readonly PublicPlayer[],
  selfSeat: number,
): PublicPlayer[] {
  return players.filter(
    (player) =>
      player.seat !== selfSeat &&
      (player.coralShells ?? 0) === 0 &&
      hasTablePair(player),
  );
}
