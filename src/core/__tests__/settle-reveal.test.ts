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

  it('reveals every player hand when four mermaids end the game instantly', () => {
    const handA = [
      card('mermaid', 'white'),
      card('mermaid', 'white'),
      card('mermaid', 'white'),
      card('fish'),
      card('fish'),
    ];
    const handB = [card('crab', 'pink')];
    const state = makeState({
      players: [player(0, handA), player(1, handB)],
      deck: [card('mermaid', 'white')],
    });
    const result = reduce(state, {
      kind: 'play-duo',
      cardIds: [handA[3]?.cardId ?? '', handA[4]?.cardId ?? ''],
    });
    expect(result.error).toBeUndefined();
    expect(result.state.phase).toBe('game-over');
    expect(result.state.winnerSeat).toBe(0);
    expect(result.state.roundResult).toBeNull();

    const publicState = toPublicState(result.state);
    for (const item of publicState.players) {
      expect(item.revealedHand).not.toBeNull();
    }
    const json = JSON.stringify(publicState);
    expect(json).toContain(handB[0]?.cardId);
  });

  it('keeps all hands revealed after the final round confirms game over', () => {
    const handA = Array.from({ length: 5 }, () => card('shell'));
    const handB = [card('fish', 'yellow')];
    const p0 = player(0, handA);
    p0.score = 38;
    const state = makeState({ players: [p0, player(1, handB)] });
    const roundEnd = reduce(state, { kind: 'declare', mode: 'stop' });
    expect(roundEnd.state.phase).toBe('round-end');
    expect(roundEnd.state.roundResult).not.toBeNull();

    let readyState = roundEnd.state;
    for (const player of readyState.players) {
      readyState = reduce(readyState, { kind: 'ready', seat: player.seat }).state;
    }
    const finished = reduce(readyState, { kind: 'next-round' });
    expect(finished.state.phase).toBe('game-over');
    expect(finished.state.winnerSeat).toBe(0);
    expect(finished.state.roundResult).not.toBeNull();

    const publicState = toPublicState(finished.state);
    for (const item of publicState.players) {
      expect(item.revealedHand).not.toBeNull();
    }
    const json = JSON.stringify(publicState);
    expect(json).toContain(handA[0]?.cardId);
    expect(json).toContain(handB[0]?.cardId);
  });
});
