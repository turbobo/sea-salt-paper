import { describe, expect, it } from 'vitest';
import { CARDS, type CardColor, type CardRef, type CardType } from '../../core/cards';
import type { ActionKind } from '../../core/types';
import {
  buildPublicKnowledge,
  cardThreat,
  opponentThreat,
} from '../public-knowledge';
import type { BotObservation, BotPlayerObservation } from '../types';

let seq = 0;

function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_pk${seq}`, type, color };
}

function player(seat: number, handCount = 0, table: CardRef[] = []): BotPlayerObservation {
  return {
    seat,
    name: `P${seat}`,
    handCount,
    table,
    revealedHand: null,
    score: 0,
    protected: false,
  };
}

function observation(patch: Partial<BotObservation> = {}): BotObservation {
  return {
    seat: 0,
    round: 1,
    phase: 'turn-draw',
    targetScore: 35,
    deckCount: 30,
    discards: [
      { top: null, count: 0 },
      { top: null, count: 0 },
    ],
    hand: [],
    table: [],
    score: 0,
    players: [player(0), player(1), player(2)],
    legalActions: [] as ActionKind[],
    drawnChoices: null,
    crabOptions: null,
    seenCards: [],
    declared: null,
    lastChancePendingSeats: [],
    ...patch,
  };
}

describe('public knowledge', () => {
  it('counts seen and own cards exactly once', () => {
    const ownCrab = card('crab');
    const seenCrab = card('crab');
    const seenShell = card('shell');
    const knowledge = buildPublicKnowledge(
      observation({
        hand: [ownCrab],
        seenCards: [ownCrab, seenCrab, seenShell],
      }),
    );

    expect(knowledge.remainingByType.crab).toBe(7);
    expect(knowledge.remainingByType.shell).toBe(5);
    expect(knowledge.knownIds.size).toBe(3);
    expect(knowledge.unseenAverageValue).toBeGreaterThan(0);
    expect(knowledge.highValueRemaining).toBeGreaterThan(0);
  });

  it('uses the pending last-chance seat as the next-opponent hint', () => {
    const knowledge = buildPublicKnowledge(
      observation({ lastChancePendingSeats: [2, 1] }),
    );
    expect(knowledge.nextSeat).toBe(2);
  });

  it('raises threat for an opponent holding more cards', () => {
    const shell = card('shell');
    const few = player(1, 1);
    const many = player(1, 5);
    const knowledge = buildPublicKnowledge(observation());

    expect(opponentThreat(many, knowledge)).toBeGreaterThan(opponentThreat(few, knowledge));
    expect(cardThreat(shell, many, knowledge)).toBeGreaterThan(cardThreat(shell, few, knowledge));
  });

  it('counts public shells before the unseen pool', () => {
    const seenShells = CARDS.filter((item) => item.type === 'shell').slice(0, 3);
    const knowledge = buildPublicKnowledge(
      observation({ seenCards: seenShells.map((item) => ({ ...item })) }),
    );
    expect(knowledge.remainingByType.shell).toBe(3);
  });
});
