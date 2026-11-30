import {
  BASE_RULES,
  deckForRules,
  type CardRef,
  type CardType,
  type StealMode,
} from '../core/cards';
import { createGame } from '../core/engine';
import type { GameState } from '../core/types';
import { buildStealTutorialState, STEAL_TUTORIAL_SEED } from './steal-state';

export type RitualReveal = Exclude<StealMode, 'random'>;

function takeCard(pool: CardRef[], type: CardType, label: string): CardRef {
  const index = pool.findIndex((card) => card.type === type);
  if (index < 0) {
    throw new Error(`ritual tutorial deck missing ${label}`);
  }
  return pool.splice(index, 1)[0] as CardRef;
}

export function buildRitualThiefState(reveal: RitualReveal): GameState {
  const state = buildStealTutorialState();
  return {
    ...state,
    rules: { ...BASE_RULES, stealMode: reveal },
  };
}

export function buildRitualVictimState(reveal: RitualReveal): GameState {
  const base = createGame({
    names: ['你', '阿福'],
    seed: STEAL_TUTORIAL_SEED + 1,
    starterSeat: 0,
    rules: { ...BASE_RULES, stealMode: reveal },
  });
  const pool = deckForRules(BASE_RULES).map((card) => ({ ...card }));
  const humanHand = [
    takeCard(pool, 'shell', 'victim shell one'),
    takeCard(pool, 'crab', 'victim crab'),
    takeCard(pool, 'fish', 'victim fish'),
    takeCard(pool, 'mermaid', 'victim mermaid'),
  ];
  const thiefHand = [
    takeCard(pool, 'boat', 'thief boat'),
    takeCard(pool, 'octopus', 'thief octopus'),
    takeCard(pool, 'shell', 'thief shell'),
  ];
  const players = base.players.map((player) => ({
    ...player,
    hand: [] as CardRef[],
    table: [] as CardRef[],
    tableGroups: [] as string[][],
    score: 0,
    revealed: false,
    jellyfishLocked: false,
    coralShells: 0,
  }));
  const victim = players[0];
  const thief = players[1];
  if (!victim || !thief) {
    throw new Error('ritual tutorial requires two seats');
  }
  victim.hand = humanHand;
  thief.hand = thiefHand;

  return {
    ...base,
    rules: { ...BASE_RULES, stealMode: reveal },
    starterReveal: null,
    phase: 'pending-steal',
    currentSeat: 1,
    deck: pool,
    discards: base.discards,
    players,
    extraTurns: 0,
    drawnChoices: null,
    pendingCrab: null,
    pendingLobster: null,
    pendingRodeo: null,
    pendingSteal: {
      thiefSeat: 1,
      victimSeat: 0,
      stage: 'arrange',
      order: humanHand.map((_, index) => index),
      orderVersion: 0,
      selectedSlot: null,
      deadlineAt: Date.now() + 18_000,
      reveal,
    },
    declared: null,
    lastChance: null,
    roundResult: null,
    readySeats: [],
    winnerSeat: null,
    lastEffect: null,
    playEvent: null,
    publicPick: null,
    autoPlay: null,
    eventLog: [],
  };
}
