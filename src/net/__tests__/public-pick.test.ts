import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import { reduce } from '../../core/engine';
import { toPublicState } from '../protocol';
import type { GameState, PlayerState } from '../../core/types';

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

describe('public pick notice', () => {
  it('publishes the crab pick card when it was the public top card', () => {
    const crabs = [card('crab'), card('crab')];
    const top = card('octopus', 'purple');
    const state = makeState({
      players: [player(0, crabs), player(1)],
      discards: [[top], []],
    });
    let result = reduce(state, {
      kind: 'play-duo',
      cardIds: [crabs[0]?.cardId ?? '', crabs[1]?.cardId ?? ''],
    });
    expect(result.error).toBeUndefined();
    expect(result.state.phase).toBe('pending-crab');

    result = reduce(result.state, { kind: 'crab-open', pile: 0 });
    result = reduce(result.state, { kind: 'crab-pick', cardId: top.cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.publicPick).toEqual({ id: 1, seat: 0, pile: 0, card: top });
    expect(result.state.lastEffect).toEqual({ type: 'crab-take', seat: 0, card: top });
    expect(JSON.stringify(toPublicState(result.state))).toContain(top.cardId);
  });

  it('redacts a crab pickup card taken from deeper in the pile', () => {
    const crabs = [card('crab'), card('crab')];
    const hidden = card('fish', 'yellow');
    const buried = card('octopus', 'purple');
    const top = card('shell', 'lightOrange');
    const state = makeState({
      players: [player(0, [hidden, ...crabs]), player(1)],
      discards: [[buried, top], []],
    });
    let result = reduce(state, {
      kind: 'play-duo',
      cardIds: [crabs[0]?.cardId ?? '', crabs[1]?.cardId ?? ''],
    });
    result = reduce(result.state, { kind: 'crab-open', pile: 0 });
    result = reduce(result.state, { kind: 'crab-pick', cardId: buried.cardId });

    const json = JSON.stringify(toPublicState(result.state));
    expect(json).not.toContain(buried.cardId);
    expect(json).not.toContain(hidden.cardId);
    expect(result.state.publicPick).toEqual({ id: 1, seat: 0, pile: 0 });
    expect(result.state.lastEffect).toEqual({ type: 'crab-take', seat: 0, card: buried });
  });

  it('does not publish the card stolen by a shark duo', () => {
    const duo = [card('shark'), card('swimmer')];
    const victimCard = card('boat', 'lightBlue');
    const state = makeState({
      players: [player(0, duo), player(1, [victimCard])],
    });
    const result = reduce(state, {
      kind: 'play-duo',
      cardIds: [duo[0]?.cardId ?? '', duo[1]?.cardId ?? ''],
      targetSeat: 1,
    });
    expect(result.error).toBeUndefined();
    expect(result.state.publicPick).toBeNull();
    expect(JSON.stringify(toPublicState(result.state))).not.toContain(victimCard.cardId);
  });
});
