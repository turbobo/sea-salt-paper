import {
  BASE_RULES,
  deckForRules,
  type CardColor,
  type CardRef,
  type CardType,
} from '../core/cards';
import { createGame } from '../core/engine';
import type { GameState } from '../core/types';

export const TUTORIAL_HUMAN_NAME = '你';
export const TUTORIAL_BOT_NAME = '阿福';
export const TUTORIAL_SEED = 20261130;

function takeCard(
  pool: CardRef[],
  type: CardType,
  label: string,
  predicate?: (card: CardRef) => boolean,
): CardRef {
  const index = pool.findIndex(
    (card) => card.type === type && (!predicate || predicate(card)),
  );
  if (index < 0) {
    throw new Error(`tutorial deck missing ${label}`);
  }
  return pool.splice(index, 1)[0] as CardRef;
}

export function buildTutorialState(): GameState {
  const base = createGame({
    names: [TUTORIAL_HUMAN_NAME, TUTORIAL_BOT_NAME],
    seed: TUTORIAL_SEED,
    starterSeat: 0,
    rules: BASE_RULES,
  });
  const pool = deckForRules(BASE_RULES).map((card) => ({ ...card }));
  const usedColors = new Set<CardColor>();

  const takeDistinct = (type: CardType): CardRef => {
    const card = takeCard(
      pool,
      type,
      `${type} with an unused color`,
      (item) => !usedColors.has(item.color),
    );
    usedColors.add(card.color);
    return card;
  };

  const humanHand = [
    takeDistinct('fish'),
    takeDistinct('fish'),
    takeDistinct('shell'),
    takeDistinct('shell'),
    takeDistinct('shell'),
    takeDistinct('mermaid'),
  ];
  const botHand = [
    takeCard(pool, 'crab', 'bot crab'),
    takeCard(pool, 'boat', 'bot boat'),
    takeCard(pool, 'shell', 'bot shell'),
  ];
  const discards: [CardRef[], CardRef[]] = [
    [takeCard(pool, 'boat', 'discard one')],
    [takeCard(pool, 'boat', 'discard two')],
  ];
  // 牌库尾部是牌堆顶部。先抽走两张杂牌，鱼对再抽到一张新颜色企鹅，正好把 6 分推到 7 分。
  const drawKeep = takeCard(
    pool,
    'crab',
    'draw keep with an unused color',
    (card) => !usedColors.has(card.color) && card.color !== 'black',
  );
  usedColors.add(drawKeep.color);
  const fishBonus = takeCard(
    pool,
    'penguin',
    'fish bonus penguin with an unused color',
    (card) => !usedColors.has(card.color),
  );
  const drawDiscard = takeCard(pool, 'boat', 'draw discard');
  const deck = [...pool, fishBonus, drawKeep, drawDiscard];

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
  const humanPlayer = players[0];
  const botPlayer = players[1];
  if (!humanPlayer || !botPlayer) {
    throw new Error('tutorial requires two seats');
  }
  humanPlayer.hand = humanHand;
  botPlayer.hand = botHand;

  return {
    ...base,
    starterReveal: null,
    phase: 'turn-draw',
    currentSeat: 0,
    deck,
    discards,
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