import { describe, expect, it } from 'vitest';
import { CARDS, type CardColor, type CardRef, type CardType } from '../../core/cards';
import type { ActionKind } from '../../core/types';
import { chooseBotAction } from '../policy';
import type { BotObservation, BotPlayerObservation } from '../types';

let seq = 0;

function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_${seq}`, type, color };
}

function player(
  seat: number,
  handCount = 0,
  score = 0,
  table: CardRef[] = [],
): BotPlayerObservation {
  return {
    seat,
    name: `P${seat}`,
    handCount,
    table,
    revealedHand: null,
    score,
    protected: false,
  };
}

function observation(patch: Partial<BotObservation> = {}): BotObservation {
  return {
    seat: 0,
    round: 1,
    phase: 'turn-draw',
    targetScore: 35,
    deckCount: 20,
    discards: [
      { top: null, count: 0 },
      { top: null, count: 0 },
    ],
    hand: [],
    table: [],
    score: 0,
    players: [player(0), player(1), player(2)],
    legalActions: [],
    drawnChoices: null,
    crabOptions: null,
    seenCards: [],
    declared: null,
    lastChancePendingSeats: [],
    ...patch,
  };
}

function legal(...kinds: ActionKind[]): ActionKind[] {
  return kinds;
}

describe('bot policy', () => {
  it('confirms the starter reveal first', () => {
    const action = chooseBotAction(
      observation({ legalActions: legal('confirm-starter') }),
      'normal',
      () => 0.5,
    );
    expect(action).toEqual({ kind: 'confirm-starter' });
  });

  it('takes a discard top that pairs with its hand instead of drawing blind', () => {
    const ownCrab = card('crab');
    const topCrab = card('crab', 'yellow');
    const action = chooseBotAction(
      observation({
        hand: [ownCrab],
        discards: [
          { top: null, count: 0 },
          { top: topCrab, count: 1 },
        ],
        legalActions: legal('draw-deck', 'take-discard'),
      }),
      'normal',
      () => 0.5,
    );
    expect(action).toEqual({ kind: 'take-discard', pile: 1 });
  });

  it('keeps the higher-value card and discards the other', () => {
    const shell = card('shell', 'green');
    const boat = card('boat', 'green');
    const action = chooseBotAction(
      observation({
        phase: 'turn-choice',
        hand: [shell],
        drawnChoices: [boat, shell],
        discards: [
          { top: card('fish'), count: 1 },
          { top: card('crab'), count: 1 },
        ],
        legalActions: legal('choose-keep'),
      }),
      'normal',
      () => 0.5,
    );
    expect(action?.kind).toBe('choose-keep');
    if (action?.kind === 'choose-keep') {
      expect(action.cardId).toBe(shell.cardId);
    }
  });

  it('plays a boat pair before other available pairs', () => {
    const boatA = card('boat');
    const boatB = card('boat');
    const action = chooseBotAction(
      observation({
        phase: 'turn-action',
        hand: [card('crab'), card('crab'), boatA, boatB],
        legalActions: legal('play-duo', 'declare', 'end-turn'),
      }),
      'normal',
      () => 0.5,
    );
    expect(action).toEqual({
      kind: 'play-duo',
      cardIds: [boatA.cardId, boatB.cardId],
    });
  });

  it('targets the leading opponent when playing shark + swimmer', () => {
    const shark = card('shark');
    const swimmer = card('swimmer');
    const action = chooseBotAction(
      observation({
        phase: 'turn-action',
        hand: [shark, swimmer],
        players: [player(0), player(1, 3, 8), player(2, 1, 18)],
        legalActions: legal('play-duo', 'end-turn'),
      }),
      'normal',
      () => 0.5,
    );
    expect(action).toEqual({
      kind: 'play-duo',
      cardIds: [shark.cardId, swimmer.cardId],
      targetSeat: 2,
    });
  });

  it('opens the more promising discard pile for a crab pair', () => {
    const action = chooseBotAction(
      observation({
        phase: 'pending-crab',
        discards: [
          { top: card('shell'), count: 2 },
          { top: card('boat'), count: 6 },
        ],
        legalActions: legal('crab-open'),
      }),
      'normal',
      () => 0.5,
    );
    expect(action).toEqual({ kind: 'crab-open', pile: 1 });
  });

  it('takes the highest-value card after opening a crab pile', () => {
    const shell = card('shell');
    const captain = card('captain');
    const action = chooseBotAction(
      observation({
        phase: 'pending-crab',
        hand: [card('sailor')],
        crabOptions: [shell, captain],
        legalActions: legal('crab-pick'),
      }),
      'normal',
      () => 0.5,
    );
    expect(action).toEqual({ kind: 'crab-pick', cardId: captain.cardId });
  });

  it('declares stop once the engine offers declare', () => {
    const hand = [
      card('shell'),
      card('shell'),
      card('shell'),
      card('shell'),
      card('shell'),
    ];
    const action = chooseBotAction(
      observation({
        phase: 'turn-action',
        hand,
        legalActions: legal('declare', 'end-turn'),
      }),
      'normal',
      () => 0.5,
    );
    expect(action).toEqual({ kind: 'declare', mode: 'stop' });
  });

  it('ends the turn when no useful action remains', () => {
    const action = chooseBotAction(
      observation({
        phase: 'turn-action',
        legalActions: legal('end-turn'),
      }),
      'normal',
      () => 0.5,
    );
    expect(action).toEqual({ kind: 'end-turn' });
  });

  it('hard difficulty steals from the opponent with more hand cards', () => {
    const shark = card('shark');
    const swimmer = card('swimmer');
    const base = observation({
      phase: 'turn-action',
      hand: [shark, swimmer],
      players: [player(0), player(1, 2, 30), player(2, 5, 10)],
      legalActions: legal('play-duo', 'end-turn'),
    });

    const hard = chooseBotAction(base, 'hard', () => 0.5);
    expect(hard).toEqual({
      kind: 'play-duo',
      cardIds: [shark.cardId, swimmer.cardId],
      targetSeat: 2,
    });

    const normal = chooseBotAction(base, 'normal', () => 0.5);
    expect(normal).toEqual({
      kind: 'play-duo',
      cardIds: [shark.cardId, swimmer.cardId],
      targetSeat: 1,
    });
  });

  it('hard difficulty buries the discard top that threatens the next player most', () => {
    const nextTable = [card('shell', 'deepBlue'), card('shell', 'deepBlue')];
    const seenShells = CARDS.filter((item) => item.type === 'shell').slice(0, 3);
    const topShell = card('shell', 'deepBlue');
    const topMermaid = card('mermaid', 'pink');
    const base = observation({
      phase: 'turn-choice',
      hand: [card('crab'), card('fish')],
      drawnChoices: [card('boat'), card('octopus')],
      discards: [
        { top: topShell, count: 3 },
        { top: topMermaid, count: 3 },
      ],
      seenCards: [...seenShells.map((item) => ({ ...item })), ...nextTable],
      players: [player(0), { ...player(1, 4, 10), table: nextTable }, player(2)],
      legalActions: legal('choose-keep'),
    });

    const hard = chooseBotAction(base, 'hard', () => 0.5);
    expect(hard?.kind).toBe('choose-keep');
    if (hard?.kind === 'choose-keep') {
      expect(hard.pile).toBe(0);
    }

    const normal = chooseBotAction(base, 'normal', () => 0.5);
    expect(normal?.kind).toBe('choose-keep');
    if (normal?.kind === 'choose-keep') {
      expect(normal.pile).toBe(1);
    }
  });
});
