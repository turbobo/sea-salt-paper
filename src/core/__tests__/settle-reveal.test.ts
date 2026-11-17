import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../cards';
import { reduce } from '../engine';
import { toPublicState } from '../../net/protocol';
import type { GameState, PlayerState } from '../types';

let seq = 0;

function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_s${seq}`, type, color };
}

function player(seat: number, hand: CardRef[] = []): PlayerState {
  return {
    seat,
    name: `P${seat}`,
    hand,
    table: [],
    score: 0,
    connected: true,
    revealed: false,
    protected: false,
  };
}

function makeState(overrides: Partial<GameState> = {}): GameState {
  return {
    round: 1,
    phase: 'turn-action',
    deck: [],
    discards: [[], []],
    players: [player(0), player(1)],
    currentSeat: 0,
    extraTurns: 0,
    rngState: 12345,
    drawnChoices: null,
    pendingCrab: null,
    declared: null,
    lastChance: null,
    roundResult: null,
    winnerSeat: null,
    lastEffect: null,
    playEvent: null,
    playEventSeq: 0,
    autoPlay: null,
    publicPick: null,
    eventLog: [],
    starterReveal: null,
    emojiEvent: null,
    ...overrides,
  };
}

describe('round end reveal', () => {
  it('reveals every player hand in the public state after the round ends', () => {
    const handA = [card('crab'), card('crab', 'pink')];
    const handB = [card('fish', 'yellow')];
    const state = makeState({
      players: [player(0, handA), player(1, handB)],
      deck: [],
    });
    const result = reduce(state, { kind: 'end-turn' });
    expect(result.error).toBeUndefined();
    expect(result.state.phase).toBe('round-end');

    const publicState = toPublicState(result.state);
    for (const item of publicState.players) {
      expect(item.revealedHand).not.toBeNull();
    }
    const json = JSON.stringify(publicState);
    expect(json).toContain(handA[0]?.cardId);
    expect(json).toContain(handB[0]?.cardId);
  });
});
