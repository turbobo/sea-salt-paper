import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import type { GameState, PlayerState } from '../../core/types';
import { getAutoAction, getAutoPilotSeat, needsAutoPilot } from '../auto-pilot';

let seq = 0;

function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_a${seq}`, type, color };
}

function player(seat: number, hand: CardRef[] = [], connected = true): PlayerState {
  return {
    seat,
    name: `P${seat}`,
    hand,
    table: [],
    score: 0,
    connected,
    revealed: false,
    protected: false,
  };
}

function makeState(overrides: Partial<GameState> = {}): GameState {
  return {
    round: 1,
    phase: 'turn-draw',
    deck: [],
    discards: [[], []],
    players: [player(0, [], false), player(1)],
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

describe('auto pilot action choice', () => {
  it('takes a discard top in the draw phase when available', () => {
    const state = makeState({ discards: [[], [card('fish')]] });
    expect(getAutoAction(state)).toEqual({ kind: 'take-discard', pile: 1 });
  });

  it('draws from the deck when no discard is available', () => {
    const state = makeState({ deck: [card('crab')] });
    expect(getAutoAction(state)).toEqual({ kind: 'draw-deck' });
  });

  it('keeps the first drawn card and discards to the only empty pile', () => {
    const first = card('shell');
    const second = card('crab');
    const state = makeState({
      phase: 'turn-choice',
      drawnChoices: [first, second],
      discards: [[card('boat')], []],
    });
    expect(getAutoAction(state)).toEqual({
      kind: 'choose-keep',
      cardId: first.cardId,
      pile: 1,
    });
  });

  it('ends the turn in the action phase', () => {
    const state = makeState({ phase: 'turn-action', players: [player(0, [], false), player(1)] });
    expect(getAutoAction(state)).toEqual({ kind: 'end-turn' });
  });

  it('opens a discard pile for a pending crab', () => {
    const state = makeState({
      phase: 'pending-crab',
      pendingCrab: { seat: 0, pileIndex: null },
      discards: [[card('octopus')], []],
    });
    expect(getAutoAction(state)).toEqual({ kind: 'crab-open', pile: 0 });
  });

  it('picks the top card after a crab pile is opened', () => {
    const top = card('octopus', 'purple');
    const state = makeState({
      phase: 'pending-crab',
      pendingCrab: { seat: 0, pileIndex: 1 },
      discards: [[], [card('fish'), top]],
    });
    expect(getAutoAction(state)).toEqual({ kind: 'crab-pick', cardId: top.cardId });
  });

  it('does not auto-act when the current player is connected', () => {
    const state = makeState({
      phase: 'turn-action',
      players: [player(0, [], true), player(1)],
    });
    expect(needsAutoPilot(state)).toBe(false);
  });

  it('stops watching at round end and game over', () => {
    expect(
      needsAutoPilot(makeState({ phase: 'round-end', players: [player(0, [], false), player(1)] })),
    ).toBe(false);
    expect(
      needsAutoPilot(makeState({ phase: 'game-over', players: [player(0, [], false), player(1)] })),
    ).toBe(false);
  });

  it('resolves an offline pepper keep choice at round end', () => {
    const state = makeState({
      phase: 'round-end',
      currentSeat: 1,
      players: [player(0, [], false), player(1, [], true)],
      pepper: {
        active: null,
        deck: [],
        discard: [],
        owners: [null, null],
        pendingChoice: { seat: 0, options: ['kraken', 'tornado'] },
        lastAward: null,
      },
    });
    expect(getAutoPilotSeat(state)).toBe(0);
    expect(needsAutoPilot(state)).toBe(true);
    expect(getAutoAction(state)).toEqual({ kind: 'pepper-keep', eventId: 'kraken' });
  });
});
