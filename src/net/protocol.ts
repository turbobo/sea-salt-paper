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
    tableGroups: player.tableGroups?.map((group) => [...group]),
    revealedHand: player.revealed ? [...player.hand] : null,
    score: player.score,
    connected: player.connected,
    protected: player.protected,
    jellyfishLocked: player.jellyfishLocked,
    starfishTrios: player.starfishTrios ?? 0,
    coralShells: player.coralShells ?? 0,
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
    pendingLobsterSeat: state.pendingLobster ? state.pendingLobster.seat : null,
    pendingRodeoSeat: state.pendingRodeo ? state.pendingRodeo.seat : null,
    pendingSteal: state.pendingSteal
      ? {
          thiefSeat: state.pendingSteal.thiefSeat,
          victimSeat: state.pendingSteal.victimSeat,
          stage: state.pendingSteal.stage,
          order: [...state.pendingSteal.order],
          orderVersion: state.pendingSteal.orderVersion,
          selectedSlot: state.pendingSteal.selectedSlot,
          deadlineAt: state.pendingSteal.deadlineAt,
          reveal: state.pendingSteal.reveal,
        }
      : null,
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
          cards: [...state.playEvent.cards],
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
    rules: state.rules ? { ...state.rules } : undefined,
    pepper: state.pepper
      ? {
          ...state.pepper,
          // 未翻开的 Pepper 事件牌堆对客户端保密。
          deck: [],
          discard: [...state.pepper.discard],
          owners: [...state.pepper.owners],
          pendingChoice: state.pepper.pendingChoice
            ? {
                ...state.pepper.pendingChoice,
                options: [...state.pepper.pendingChoice.options],
              }
            : null,
        }
      : null,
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

  const stealHand =
    state.pendingSteal?.reveal === 'open' && state.pendingSteal.thiefSeat === seat
      ? [...(state.players[state.pendingSteal.victimSeat]?.hand ?? [])]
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
    crab:
      state.pendingCrab?.seat === seat
        ? {
            ...state.pendingCrab,
            ...(state.pendingCrab.firstPile !== undefined
              ? { firstPile: state.pendingCrab.firstPile }
              : {}),
          }
        : null,
    lobsterOptions:
      state.pendingLobster?.seat === seat ? [...state.pendingLobster.options] : null,
    stealHand,
    rodeoOptions:
      state.pendingRodeo?.seat === seat
        ? {
            ...state.pendingRodeo,
            options: state.pendingRodeo.options ? [...state.pendingRodeo.options] : undefined,
            targetHand: state.pendingRodeo.targetHand ? [...state.pendingRodeo.targetHand] : undefined,
            groups: state.pendingRodeo.groups
              ? state.pendingRodeo.groups.map((group) => [...group])
              : undefined,
            targetTableGroup: state.pendingRodeo.targetTableGroup
              ? [...state.pendingRodeo.targetTableGroup]
              : undefined,
          }
        : null,
    pepperChoice:
      state.pepper?.pendingChoice?.seat === seat
        ? {
            ...state.pepper.pendingChoice,
            options: [...state.pepper.pendingChoice.options],
          }
        : null,
    lastEffect,
    privateEvents,
  };
}
