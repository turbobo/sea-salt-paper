import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import type { GameState, PlayerState } from '../../core/types';
import { toPrivateState, toPublicState } from '../protocol';

let seq = 0;

function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_p${seq}`, type, color };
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

describe('view privacy', () => {
  it('never exposes hidden hands or buried discard cards', () => {
    const shell = card('shell', 'lightOrange');
    const fish = card('fish', 'yellow');
    const crab = card('crab');
    const buried = card('octopus', 'purple');
    const top = card('boat', 'lightBlue');
    const state = makeState({
      players: [player(0, [shell, fish]), player(1, [crab])],
      discards: [[buried, top], []],
    });

    const publicState = toPublicState(state);
    const json = JSON.stringify(publicState);
    expect(json).not.toContain(shell.cardId);
    expect(json).not.toContain(fish.cardId);
    expect(json).not.toContain(crab.cardId);
    expect(json).not.toContain(buried.cardId);
    expect(publicState.discards[0]?.cardId).toBe(top.cardId);
    expect(publicState.discardCounts).toEqual([2, 0]);
    expect(publicState.players[0]?.handCount).toBe(2);
  });

  it('gives each seat only its own hand', () => {
    const shell = card('shell');
    const crab = card('crab');
    const state = makeState({
      players: [player(0, [shell]), player(1, [crab])],
    });

    const own = toPrivateState(state, 0);
    expect(own.hand.map((item) => item.cardId)).toEqual([shell.cardId]);
    expect(own.hand.map((item) => item.cardId)).not.toContain(crab.cardId);

    const other = toPrivateState(state, 1);
    expect(other.hand.map((item) => item.cardId)).toEqual([crab.cardId]);
  });

  it('reveals hands only after a call', () => {
    const crab = card('crab');
    const state = makeState({ players: [player(0, []), player(1, [crab])] });
    const before = toPublicState(state);
    expect(before.players[1]?.revealedHand).toBeNull();

    state.players[1]!.revealed = true;
    const after = toPublicState(state);
    expect(after.players[1]?.revealedHand?.map((item) => item.cardId)).toEqual([
      crab.cardId,
    ]);
  });

  it('sends drawn choices only to the current seat', () => {
    const first = card('fish');
    const second = card('shell');
    const state = makeState({
      phase: 'turn-choice',
      currentSeat: 0,
      drawnChoices: [first, second],
    });
    expect(toPrivateState(state, 0).drawnChoices).toHaveLength(2);
    expect(toPrivateState(state, 1).drawnChoices).toBeNull();
  });

  it('exposes a crab pile only to the acting seat', () => {
    const buried = card('shell');
    const top = card('octopus');
    const state = makeState({
      phase: 'pending-crab',
      pendingCrab: { seat: 0, pileIndex: 0 },
      discards: [[buried, top], []],
    });
    const own = toPrivateState(state, 0);
    expect(own.crabOptions?.map((item) => item.cardId)).toEqual([
      buried.cardId,
      top.cardId,
    ]);
    expect(toPrivateState(state, 1).crabOptions).toBeNull();
    const publicJson = JSON.stringify(toPublicState(state));
    expect(publicJson).not.toContain(buried.cardId);
  });
});
