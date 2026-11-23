import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../cards';
import { reduce } from '../engine';
import type { GameLogEntry, GameState, PlayerState } from '../types';

let seq = 0;

function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_g${seq}`, type, color };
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

describe('game event log', () => {
  it('records a full draw-choose round in order', () => {
    const deck = [card('crab'), card('fish')];
    let state = makeState({ phase: 'turn-draw', deck });
    let result = reduce(state, { kind: 'draw-deck' });
    expect(result.error).toBeUndefined();
    const keep = result.state.drawnChoices?.[0];
    expect(keep).toBeTruthy();
    if (!keep) {
      return;
    }
    result = reduce(result.state, { kind: 'choose-keep', cardId: keep.cardId, pile: 0 });
    expect(result.error).toBeUndefined();

    const log = result.state.eventLog;
    expect(log.map((entry) => entry.kind)).toEqual(['draw-deck', 'discard']);
    expect(log[0]?.round).toBe(1);
    expect(log[1]?.round).toBe(1);
    expect(log[1]?.card?.cardId).not.toBe(keep.cardId);
  });

  it('never logs kept cards, fish draws or stolen cards', () => {
    const keepCard = card('shell');
    const dropCard = card('crab');
    const state = makeState({
      phase: 'turn-choice',
      drawnChoices: [keepCard, dropCard],
      players: [player(0), player(1)],
    });
    const result = reduce(state, {
      kind: 'choose-keep',
      cardId: keepCard.cardId,
      pile: 0,
    });
    const json = JSON.stringify(result.state.eventLog);
    expect(json).not.toContain(keepCard.cardId);
    expect(json).toContain(dropCard.cardId);

    const fishCards = [card('fish'), card('fish')];
    const fishState = makeState({
      players: [player(0, fishCards), player(1)],
      deck: [card('boat', 'lightBlue')],
    });
    const fishResult = reduce(fishState, {
      kind: 'play-duo',
      cardIds: [fishCards[0]?.cardId ?? '', fishCards[1]?.cardId ?? ''],
    });
    expect(JSON.stringify(fishResult.state.eventLog)).not.toContain('boat');
  });

  it('logs the crab card when it was the public top card', () => {
    const crabs = [card('crab'), card('crab')];
    const taken = card('octopus', 'purple');
    const state = makeState({
      players: [player(0, crabs), player(1)],
      discards: [[taken], []],
    });
    let result = reduce(state, {
      kind: 'play-duo',
      cardIds: [crabs[0]?.cardId ?? '', crabs[1]?.cardId ?? ''],
    });
    result = reduce(result.state, { kind: 'crab-open', pile: 0 });
    result = reduce(result.state, { kind: 'crab-pick', cardId: taken.cardId });

    expect(result.state.eventLog.at(-1)).toMatchObject({
      kind: 'crab-pick',
      seat: 0,
      pile: 0,
      card: taken,
    });
  });

  it('never logs a crab card taken from deeper in the pile', () => {
    const crabs = [card('crab'), card('crab')];
    const buried = card('octopus', 'purple');
    const top = card('fish', 'yellow');
    const state = makeState({
      players: [player(0, crabs), player(1)],
      discards: [[buried, top], []],
    });
    let result = reduce(state, {
      kind: 'play-duo',
      cardIds: [crabs[0]?.cardId ?? '', crabs[1]?.cardId ?? ''],
    });
    result = reduce(result.state, { kind: 'crab-open', pile: 0 });
    result = reduce(result.state, { kind: 'crab-pick', cardId: buried.cardId });

    const entry = result.state.eventLog.at(-1);
    expect(entry).toMatchObject({ kind: 'crab-pick', seat: 0, pile: 0 });
    expect(entry?.card).toBeUndefined();
    expect(JSON.stringify(result.state.eventLog)).not.toContain(buried.cardId);
  });

  it('records duos and declares', () => {
    const boats = [card('boat'), card('boat')];
    const state = makeState({
      players: [player(0, boats), player(1)],
      deck: [card('fish')],
    });
    const result = reduce(state, {
      kind: 'play-duo',
      cardIds: [boats[0]?.cardId ?? '', boats[1]?.cardId ?? ''],
    });
    expect(result.state.eventLog[0]).toMatchObject({ kind: 'play-duo', duo: 'boat', effect: 'boat' });
  });

  it('caps the log at 200 entries', () => {
    const full: GameLogEntry[] = Array.from({ length: 201 }, (_, index) => ({
      id: index + 1,
      round: 1,
      kind: 'draw-deck' as const,
      seat: 0,
    }));
    const top = card('octopus', 'purple');
    const state = makeState({ phase: 'turn-draw', discards: [[top], []], eventLog: full });
    const result = reduce(state, { kind: 'take-discard', pile: 0 });
    expect(result.state.eventLog).toHaveLength(200);
    expect(result.state.eventLog[199]?.card?.cardId).toBe(top.cardId);
  });
});
