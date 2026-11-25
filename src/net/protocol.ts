import type { CardRef } from '../core/cards';
import { getLegalActions } from '../core/engine';
import type {
  GameState,
  PrivateState,
  PrivateStealEvent,
  PublicPlayer,
  PublicState,
} from '../core/types';

function topOf(pile: readonly CardRef[]): CardRef | null {
  return pile.length > 0 ? (pile[pile.length - 1] as CardRef) : null;
}

export function toPublicState(state: GameState): PublicState {
  const players: PublicPlayer[] = state.players.map((player) => ({
    seat: player.seat,
    name: player.name,
    handCount: player.hand.length,
    table: [...player.table],
    revealedHand: player.revealed ? [...player.hand] : null,
    score: player.score,
    connected: player.connected,
    protected: player.protected,
  }));

  return {
    round: state.round,
    phase: state.phase,
    currentSeat: state.currentSeat,
    deckCount: state.deck.length,
    discards: [topOf(state.discards[0]), topOf(state.discards[1])],
    discardCounts: [state.discards[0].length, state.discards[1].length],
    players,
    declared: state.declared ? { ...state.declared } : null,
    lastChancePendingSeats: state.lastChance
      ? [...state.lastChance.pendingSeats]
      : [],
    pendingCrabSeat: state.pendingCrab ? state.pendingCrab.seat : null,
    roundResult: state.roundResult
      ? {
          ...state.roundResult,
          entries: state.roundResult.entries.map((entry) => ({ ...entry })),
        }
      : null,
    readySeats: [...(state.readySeats ?? [])],
    winnerSeat: state.winnerSeat,
    playEvent: state.playEvent
      ? {
          ...state.playEvent,
          cards: [...state.playEvent.cards] as [CardRef, CardRef],
        }
      : null,
    autoPlay: state.autoPlay ? { ...state.autoPlay } : null,
    publicPick: state.publicPick
      ? {
          ...state.publicPick,
          card: state.publicPick.card ? { ...state.publicPick.card } : undefined,
        }
      : null,
    eventLog: (state.eventLog ?? []).map((entry) => ({
      ...entry,
      card: entry.card ? { ...entry.card } : undefined,
    })),
    starterReveal: state.starterReveal ? { ...state.starterReveal } : null,
    emojiEvent: state.emojiEvent ? { ...state.emojiEvent } : null,
  };
}

export function toPrivateState(state: GameState, seat: number): PrivateState {
  const player = state.players[seat];
  if (!player) {
    throw new Error(`player ${seat} not found`);
  }

  const crabOptions =
    state.pendingCrab &&
    state.pendingCrab.seat === seat &&
    state.pendingCrab.pileIndex !== null
      ? [...state.discards[state.pendingCrab.pileIndex]]
      : null;

  const lastEffect =
    state.lastEffect &&
    (state.lastEffect.seat === seat || state.lastEffect.fromSeat === seat)
      ? state.lastEffect
      : null;
  const privateEvents: PrivateStealEvent[] = (state.privateEvents ?? [])
    .filter((event) => event.actorSeat === seat || event.victimSeat === seat)
    .map((event) => ({ ...event, card: { ...event.card } }));

  return {
    seat,
    hand: [...player.hand],
    legalActions: getLegalActions(state, seat),
    drawnChoices:
      state.currentSeat === seat && state.drawnChoices
        ? [...state.drawnChoices]
        : null,
    crabOptions,
    lastEffect,
    privateEvents,
  };
}
