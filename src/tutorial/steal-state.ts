import {
  BASE_RULES,
  deckForRules,
  type CardRef,
  type CardType,
} from '../core/cards';
import { createGame } from '../core/engine';
import type { GameState } from '../core/types';

export const STEAL_TUTORIAL_SEED = 20261201;
export const STEAL_TUTORIAL_NAMES = ['你', '阿福', '小美'] as const;

function takeCard(pool: CardRef[], type: CardType, label: string): CardRef {
  const index = pool.findIndex((card) => card.type === type);
  if (index < 0) {
    throw new Error(`steal tutorial deck missing ${label}`);
  }
  return pool.splice(index, 1)[0] as CardRef;
}

export function buildStealTutorialState(): GameState {
  const base = createGame({
    names: [...STEAL_TUTORIAL_NAMES],
    seed: STEAL_TUTORIAL_SEED,
    starterSeat: 0,
    rules: BASE_RULES,
  });
  const pool = deckForRules(BASE_RULES).map((card) => ({ ...card }));
  const humanHand = [
    takeCard(pool, 'shark', 'shark'),
    takeCard(pool, 'swimmer', 'swimmer'),
    takeCard(pool, 'shell', 'shell one'),
    takeCard(pool, 'shell', 'shell two'),
    takeCard(pool, 'mermaid', 'mermaid'),
  ];
  const botOneHand = [
    takeCard(pool, 'crab', 'bot one crab'),
    takeCard(pool, 'boat', 'bot one boat'),
    takeCard(pool, 'octopus', 'bot one octopus'),
  ];
  const botTwoHand = [
    takeCard(pool, 'crab', 'bot two crab'),
    takeCard(pool, 'fish', 'bot two fish'),
    takeCard(pool, 'shell', 'bot two shell'),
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
  const human = players[0];
  const botOne = players[1];
  const botTwo = players[2];
  if (!human || !botOne || !botTwo) {
    throw new Error('steal tutorial requires three seats');
  }
  human.hand = humanHand;
  botOne.hand = botOneHand;
  botTwo.hand = botTwoHand;

  return {
    ...base,
    starterReveal: null,
    phase: 'turn-action',
    currentSeat: 0,
    deck: pool,
    discards: base.discards,
    players,
    extraTurns: 0,
    drawnChoices: null,
    pendingCrab: null,
    pendingLobster: null,
    pendingRodeo: null,
    pendingSteal: null,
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
