import { getTargetScore } from '../core/engine';
import type { GameState } from '../core/types';
import type { BotObservation, BotPlayerObservation } from '../bot/types';
import { toPrivateState, toPublicState } from './protocol';

/**
 * 把房主完整状态裁剪成电脑可见信息。
 * 这里刻意不读取 deck 顺序、其他玩家手牌和其他人的私密候选。
 */
export function buildBotObservation(
  state: GameState,
  seat: number,
): BotObservation {
  const publicState = toPublicState(state);
  const privateState = toPrivateState(state, seat);
  const players: BotPlayerObservation[] = publicState.players.map((player) => ({
    seat: player.seat,
    name: player.name,
    handCount: player.handCount,
    table: player.table.map((card) => ({ ...card })),
    revealedHand: player.revealedHand
      ? player.revealedHand.map((card) => ({ ...card }))
      : null,
    score: player.score,
    protected: player.protected,
  }));

  return {
    seat,
    round: publicState.round,
    phase: publicState.phase,
    targetScore: getTargetScore(publicState.players.length),
    deckCount: publicState.deckCount,
    discards: [
      {
        top: publicState.discards[0] ? { ...publicState.discards[0] } : null,
        count: publicState.discardCounts[0],
      },
      {
        top: publicState.discards[1] ? { ...publicState.discards[1] } : null,
        count: publicState.discardCounts[1],
      },
    ],
    hand: privateState.hand.map((card) => ({ ...card })),
    table: (publicState.players[seat]?.table ?? []).map((card) => ({ ...card })),
    score: publicState.players[seat]?.score ?? 0,
    players,
    legalActions: [...privateState.legalActions],
    drawnChoices: privateState.drawnChoices
      ? privateState.drawnChoices.map((card) => ({ ...card }))
      : null,
    crabOptions: privateState.crabOptions
      ? privateState.crabOptions.map((card) => ({ ...card }))
      : null,
    declared: publicState.declared ? { ...publicState.declared } : null,
    lastChancePendingSeats: [...publicState.lastChancePendingSeats],
  };
}
