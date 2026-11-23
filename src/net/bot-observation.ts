import { getTargetScore } from '../core/engine';
import type { CardRef } from '../core/cards';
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
  const seen = new Map<string, CardRef>();
  const remember = (card: CardRef | null | undefined) => {
    if (card) {
      seen.set(card.cardId, { ...card });
    }
  };
  for (const player of publicState.players) {
    for (const card of player.table) {
      remember(card);
    }
    for (const card of player.revealedHand ?? []) {
      remember(card);
    }
  }
  for (const card of publicState.discards) {
    remember(card);
  }
  for (const entry of publicState.eventLog) {
    remember(entry.card);
  }
  remember(publicState.playEvent?.cards[0]);
  remember(publicState.playEvent?.cards[1]);
  remember(publicState.publicPick?.card);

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
    seenCards: [...seen.values()],
    declared: publicState.declared ? { ...publicState.declared } : null,
    lastChancePendingSeats: [...publicState.lastChancePendingSeats],
  };
}
