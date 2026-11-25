import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../cards';
import { getLegalActions, reduce } from '../engine';
import type { GameState, PlayerState } from '../types';

let seq = 0;

function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_e${seq}`, type, color };
}

function player(seat: number, hand: CardRef[] = [], table: CardRef[] = []): PlayerState {
  return {
    seat,
    name: `P${seat}`,
    hand,
    table,
    score: 0,
    connected: true,
    revealed: false,
    protected: false,
  };
}

function makeState(overrides: Partial<GameState> = {}): GameState {
  const players = overrides.players ?? [player(0), player(1)];
  return {
    round: 1,
    phase: 'turn-action',
    deck: [],
    discards: [[], []],
    players,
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

describe('engine turn actions', () => {
  it('draws two and keeps one with a discard', () => {
    const deck = [card('crab'), card('fish'), card('shell')];
    const state = makeState({ phase: 'turn-draw', deck });
    const drawn = reduce(state, { kind: 'draw-deck' });
    expect(drawn.error).toBeUndefined();
    expect(drawn.state.phase).toBe('turn-choice');
    expect(drawn.state.deck).toHaveLength(1);
    const choices = drawn.state.drawnChoices ?? [];
    expect(choices).toHaveLength(2);
    const keep = choices[0];
    expect(keep).toBeTruthy();
    if (!keep) {
      return;
    }
    const kept = reduce(drawn.state, { kind: 'choose-keep', cardId: keep.cardId, pile: 0 });
    expect(kept.error).toBeUndefined();
    expect(kept.state.players[0]?.hand).toHaveLength(1);
    expect(kept.state.discards[0]).toHaveLength(1);
    expect(kept.state.phase).toBe('turn-action');
  });

  it('takes the top discard', () => {
    const top = card('octopus', 'purple');
    const state = makeState({ phase: 'turn-draw', discards: [[card('crab')], [top]] });
    const result = reduce(state, { kind: 'take-discard', pile: 1 });
    expect(result.error).toBeUndefined();
    expect(result.state.players[0]?.hand[0]?.cardId).toBe(top.cardId);
    expect(result.state.phase).toBe('turn-action');
  });

  it('plays a boat duo for an extra turn', () => {
    const boats = [card('boat'), card('boat')];
    const state = makeState({
      players: [player(0, boats), player(1)],
      deck: [card('fish', 'green')],
    });
    let result = reduce(state, {
      kind: 'play-duo',
      cardIds: [boats[0]?.cardId ?? '', boats[1]?.cardId ?? ''],
    });
    expect(result.error).toBeUndefined();
    expect(result.state.extraTurns).toBe(1);
    expect(result.state.playEvent?.effect).toBe('boat');
    expect(result.state.playEvent?.cards.map((item) => item.cardId)).toEqual([
      boats[0]?.cardId,
      boats[1]?.cardId,
    ]);
    result = reduce(result.state, { kind: 'end-turn' });
    expect(result.state.currentSeat).toBe(0);
    expect(result.state.phase).toBe('turn-draw');
  });

  it('starts the queued extra turn by drawing directly', () => {
    const boats = [card('boat'), card('boat')];
    const deck = [card('crab'), card('fish'), card('shell')];
    const state = makeState({
      players: [player(0, boats), player(1)],
      deck,
    });
    const played = reduce(state, {
      kind: 'play-duo',
      cardIds: [boats[0]?.cardId ?? '', boats[1]?.cardId ?? ''],
    });
    expect(played.error).toBeUndefined();
    expect(getLegalActions(played.state, 0)).toContain('draw-deck');

    const result = reduce(played.state, { kind: 'draw-deck' });
    expect(result.error).toBeUndefined();
    expect(result.state.extraTurns).toBe(0);
    expect(result.state.phase).toBe('turn-choice');
    expect(result.state.drawnChoices).toHaveLength(2);
    expect(result.state.players[0]?.hand).toHaveLength(0);
  });

  it('starts the queued extra turn by taking a discard', () => {
    const boats = [card('boat'), card('boat')];
    const top = card('octopus', 'purple');
    const state = makeState({
      players: [player(0, boats), player(1)],
      discards: [[card('crab')], [top]],
    });
    const played = reduce(state, {
      kind: 'play-duo',
      cardIds: [boats[0]?.cardId ?? '', boats[1]?.cardId ?? ''],
    });
    expect(played.error).toBeUndefined();
    expect(getLegalActions(played.state, 0)).toContain('take-discard');

    const result = reduce(played.state, { kind: 'take-discard', pile: 1 });
    expect(result.error).toBeUndefined();
    expect(result.state.extraTurns).toBe(0);
    expect(result.state.phase).toBe('turn-action');
    expect(result.state.players[0]?.hand[0]?.cardId).toBe(top.cardId);
  });

  it('does not allow drawing directly without a queued extra turn', () => {
    const state = makeState({
      players: [player(0), player(1)],
      deck: [card('crab'), card('fish')],
      discards: [[card('octopus')], []],
    });
    expect(getLegalActions(state, 0)).not.toContain('draw-deck');
    expect(getLegalActions(state, 0)).not.toContain('take-discard');
    expect(reduce(state, { kind: 'draw-deck' }).error).toBe('not in draw phase');
    expect(reduce(state, { kind: 'take-discard', pile: 0 }).error).toBe(
      'not in draw phase',
    );
  });

  it('does not grant an extra turn for a boat duo during last chance', () => {
    const boats = [card('boat'), card('boat')];
    const state = makeState({
      players: [player(0, boats), player(1), player(2)],
      deck: [card('fish', 'green')],
      lastChance: { declarerSeat: 2, pendingSeats: [0, 1] },
    });
    const result = reduce(state, {
      kind: 'play-duo',
      cardIds: [boats[0]?.cardId ?? '', boats[1]?.cardId ?? ''],
    });
    expect(result.error).toBeUndefined();
    expect(result.state.extraTurns).toBe(0);
    expect(result.state.playEvent?.effect).toBe('boat-no-extra');
  });

  it('draws a card with a fish duo', () => {
    const fishCards = [card('fish'), card('fish')];
    const top = card('shell', 'lightOrange');
    const state = makeState({
      players: [player(0, fishCards), player(1)],
      deck: [top],
    });
    const result = reduce(state, {
      kind: 'play-duo',
      cardIds: [fishCards[0]?.cardId ?? '', fishCards[1]?.cardId ?? ''],
    });
    expect(result.error).toBeUndefined();
    expect(result.state.players[0]?.hand.map((item) => item.cardId)).toContain(top.cardId);
    expect(result.state.lastEffect?.type).toBe('fish-draw');
    expect(result.state.playEvent?.effect).toBe('fish');
    expect(result.state.playEvent?.cards.map((item) => item.type)).toEqual(['fish', 'fish']);
    expect(JSON.stringify(result.state.playEvent)).not.toContain(top.cardId);
  });

  it('resolves a crab duo through open and pick', () => {
    const crabs = [card('crab'), card('crab')];
    const target = card('shell', 'lightOrange');
    const other = card('octopus', 'purple');
    const state = makeState({
      players: [player(0, crabs), player(1)],
      discards: [[other, target], []],
    });
    let result = reduce(state, {
      kind: 'play-duo',
      cardIds: [crabs[0]?.cardId ?? '', crabs[1]?.cardId ?? ''],
    });
    expect(result.state.phase).toBe('pending-crab');
    expect(result.state.pendingCrab?.pileIndex).toBeNull();
    result = reduce(result.state, { kind: 'crab-open', pile: 0 });
    expect(result.state.pendingCrab?.pileIndex).toBe(0);
    result = reduce(result.state, { kind: 'crab-pick', cardId: target.cardId });
    expect(result.error).toBeUndefined();
    expect(result.state.players[0]?.hand.map((item) => item.cardId)).toContain(target.cardId);
    expect(result.state.discards[0].map((item) => item.cardId)).not.toContain(target.cardId);
    expect(result.state.phase).toBe('turn-action');
  });

  it('skips the crab effect when both discard piles are empty', () => {
    const crabs = [card('crab'), card('crab')];
    const state = makeState({
      players: [player(0, crabs), player(1)],
      discards: [[], []],
    });
    const result = reduce(state, {
      kind: 'play-duo',
      cardIds: [crabs[0]?.cardId ?? '', crabs[1]?.cardId ?? ''],
    });
    expect(result.error).toBeUndefined();
    expect(result.state.phase).toBe('turn-action');
    expect(result.state.pendingCrab).toBeNull();
    expect(result.state.players[0]?.table).toHaveLength(2);
    expect(result.state.playEvent?.effect).toBe('crab-empty');
  });

  it('steals a random card from an unprotected opponent', () => {
    const duo = [card('shark'), card('swimmer')];
    const target = card('fish', 'yellow');
    const state = makeState({
      players: [player(0, duo), player(1, [target])],
    });
    const result = reduce(state, {
      kind: 'play-duo',
      cardIds: [duo[0]?.cardId ?? '', duo[1]?.cardId ?? ''],
      targetSeat: 1,
    });
    expect(result.error).toBeUndefined();
    expect(result.state.players[0]?.hand.map((item) => item.cardId)).toContain(target.cardId);
    expect(result.state.players[1]?.hand).toHaveLength(0);
    expect(result.state.lastEffect?.type).toBe('steal');
    expect(result.state.playEvent?.effect).toBe('steal');
    expect(result.state.playEvent?.targetSeat).toBe(1);
  });

  it('does not steal from a protected opponent', () => {
    const duo = [card('shark'), card('swimmer')];
    const protectedPlayer = { ...player(1, [card('fish')]), protected: true };
    const state = makeState({
      players: [player(0, duo), protectedPlayer],
    });
    const result = reduce(state, {
      kind: 'play-duo',
      cardIds: [duo[0]?.cardId ?? '', duo[1]?.cardId ?? ''],
      targetSeat: 1,
    });
    expect(result.state.players[1]?.hand).toHaveLength(1);
    expect(result.state.lastEffect).toBeNull();
    expect(result.state.playEvent?.effect).toBe('steal-none');
  });

  it('does not steal from a revealed player (last-chance declarer)', () => {
    const duo = [card('shark'), card('swimmer')];
    const revealedPlayer = { ...player(1, [card('fish')]), revealed: true };
    const state = makeState({
      players: [player(0, duo), revealedPlayer],
    });
    const result = reduce(state, {
      kind: 'play-duo',
      cardIds: [duo[0]?.cardId ?? '', duo[1]?.cardId ?? ''],
      targetSeat: 1,
    });
    expect(result.state.players[1]?.hand).toHaveLength(1);
    expect(result.state.lastEffect).toBeNull();
    expect(result.state.playEvent?.effect).toBe('steal-none');
  });

  it('skips revealed players when auto-selecting a steal target', () => {
    const duo = [card('shark'), card('swimmer')];
    const target = card('shell', 'lightOrange');
    const revealedPlayer = { ...player(1, [card('fish')]), revealed: true };
    const state = makeState({
      players: [player(0, duo), revealedPlayer, player(2, [target])],
    });
    const result = reduce(state, {
      kind: 'play-duo',
      cardIds: [duo[0]?.cardId ?? '', duo[1]?.cardId ?? ''],
    });
    expect(result.state.players[0]?.hand.map((item) => item.cardId)).toContain(
      target.cardId,
    );
    expect(result.state.players[1]?.hand).toHaveLength(1);
    expect(result.state.playEvent?.effect).toBe('steal');
    expect(result.state.playEvent?.targetSeat).toBe(2);
  });

  it('ends the round without scoring when the deck is empty', () => {
    const state = makeState({ phase: 'turn-draw', deck: [], discards: [[], []] });
    const result = reduce(state, { kind: 'end-turn' });
    expect(result.error).toBeUndefined();
    expect(result.state.phase).toBe('round-end');
    expect(result.state.roundResult?.reason).toBe('deck-empty');
    expect(result.state.roundResult?.entries.every((entry) => entry.total === 0)).toBe(true);
  });

  it('rejects actions in the wrong phase', () => {
    const state = makeState({ phase: 'turn-draw' });
    const result = reduce(state, { kind: 'play-duo', cardIds: ['a', 'b'] });
    expect(result.error).toBeTruthy();
    expect(result.state).toBe(state);
  });
});

describe('engine declarations', () => {
  it('scores STOP without color bonuses', () => {
    const shells = Array.from({ length: 5 }, () => card('shell'));
    const state = makeState({
      players: [player(0, shells), player(1, [card('crab', 'yellow')])],
      currentSeat: 0,
    });
    const result = reduce(state, { kind: 'declare', mode: 'stop' });
    expect(result.error).toBeUndefined();
    expect(result.state.phase).toBe('round-end');
    const entries = result.state.roundResult?.entries ?? [];
    const own = entries.find((entry) => entry.seat === 0);
    const other = entries.find((entry) => entry.seat === 1);
    expect(own?.cardPoints).toBe(8);
    expect(own?.colorBonus).toBe(5);
    expect(own?.total).toBe(8);
    expect(other?.total).toBe(0);
  });

  it('awards declarer card points and color bonus when last chance wins', () => {
    const shells = Array.from({ length: 5 }, () => card('shell'));
    const state = makeState({
      players: [player(0, shells), player(1, [card('crab', 'yellow')])],
      currentSeat: 0,
      deck: [card('fish', 'green'), card('fish', 'green'), card('fish', 'green')],
    });
    let result = reduce(state, { kind: 'declare', mode: 'last-chance' });
    expect(result.state.currentSeat).toBe(1);
    expect(result.state.phase).toBe('turn-draw');
    result = reduce(result.state, { kind: 'draw-deck' });
    const choice = result.state.drawnChoices?.[0];
    expect(choice).toBeTruthy();
    if (!choice) {
      return;
    }
    result = reduce(result.state, { kind: 'choose-keep', cardId: choice.cardId, pile: 0 });
    result = reduce(result.state, { kind: 'end-turn' });
    expect(result.state.phase).toBe('round-end');
    const entries = result.state.roundResult?.entries ?? [];
    const own = entries.find((entry) => entry.seat === 0);
    const other = entries.find((entry) => entry.seat === 1);
    expect(own?.total).toBe(8 + 5);
    expect(other?.total).toBe(other?.colorBonus);
  });

  it('awards only color bonus to declarer when last chance loses', () => {
    const fiveShells = Array.from({ length: 5 }, () => card('shell'));
    const sixShells = Array.from({ length: 6 }, () => card('shell'));
    const state = makeState({
      players: [player(0, fiveShells), player(1, sixShells)],
      currentSeat: 0,
      deck: [card('crab', 'yellow'), card('crab', 'yellow'), card('crab', 'yellow')],
    });
    let result = reduce(state, { kind: 'declare', mode: 'last-chance' });
    result = reduce(result.state, { kind: 'draw-deck' });
    const choice = result.state.drawnChoices?.[0];
    expect(choice).toBeTruthy();
    if (!choice) {
      return;
    }
    result = reduce(result.state, { kind: 'choose-keep', cardId: choice.cardId, pile: 0 });
    result = reduce(result.state, { kind: 'end-turn' });
    expect(result.state.phase).toBe('round-end');
    const entries = result.state.roundResult?.entries ?? [];
    const own = entries.find((entry) => entry.seat === 0);
    const other = entries.find((entry) => entry.seat === 1);
    expect(own?.total).toBe(5);
    expect(other?.total).toBe(other?.cardPoints);
  });

  it('rejects declaring during the last chance turn', () => {
    const shells = Array.from({ length: 5 }, () => card('shell'));
    const state = makeState({
      players: [player(0, []), player(1, shells)],
      currentSeat: 1,
      phase: 'turn-action',
      declared: { seat: 0, mode: 'last-chance' },
      lastChance: { declarerSeat: 0, pendingSeats: [1] },
    });
    const result = reduce(state, { kind: 'declare', mode: 'stop' });
    expect(result.error).toBeTruthy();
  });

  it('blocks the first turn until the starter confirms', () => {
    const state = makeState({
      players: [player(0), player(1)],
      phase: 'turn-draw',
      starterReveal: { seat: 0, color: 'deepBlue' },
      deck: [card('crab'), card('fish')],
    });
    expect(getLegalActions(state, 0)).toEqual(['confirm-starter']);
    expect(getLegalActions(state, 1)).toEqual([]);
    const confirmed = reduce(state, { kind: 'confirm-starter' });
    expect(confirmed.error).toBeUndefined();
    expect(confirmed.state.starterReveal).toBeNull();
    expect(getLegalActions(confirmed.state, 0)).toContain('draw-deck');
  });

  it('requires every seat to ready before advancing the round', () => {
    const shells = Array.from({ length: 5 }, () => card('shell'));
    const state = makeState({
      players: [player(0, shells), player(1)],
      currentSeat: 0,
      phase: 'turn-action',
    });
    const ended = reduce(state, { kind: 'declare', mode: 'stop' });
    expect(ended.state.phase).toBe('round-end');
    expect(ended.state.readySeats).toEqual([]);
    expect(reduce(ended.state, { kind: 'next-round' }).error).toBeTruthy();

    let ready = reduce(ended.state, { kind: 'ready', seat: 0 }).state;
    ready = reduce(ready, { kind: 'ready', seat: 0 }).state;
    expect(ready.readySeats).toEqual([0]);
    expect(reduce(ready, { kind: 'next-round' }).error).toBeTruthy();

    ready = reduce(ready, { kind: 'ready', seat: 1 }).state;
    const advanced = reduce(ready, { kind: 'next-round' });
    expect(advanced.error).toBeUndefined();
    expect(advanced.state.round).toBe(2);
    expect(advanced.state.readySeats).toEqual([]);
  });

  it('allows the host to force the round advance', () => {
    const shells = Array.from({ length: 5 }, () => card('shell'));
    const ended = reduce(
      makeState({
        players: [player(0, shells), player(1)],
        currentSeat: 0,
        phase: 'turn-action',
      }),
      { kind: 'declare', mode: 'stop' },
    );
    expect(ended.state.phase).toBe('round-end');
    const advanced = reduce(ended.state, { kind: 'next-round', force: true });
    expect(advanced.error).toBeUndefined();
    expect(advanced.state.round).toBe(2);
  });

  it('wins instantly with four mermaids', () => {
    const hand = [
      card('mermaid', 'white'),
      card('mermaid', 'white'),
      card('mermaid', 'white'),
      card('fish'),
      card('fish'),
    ];
    const mermaid = card('mermaid', 'white');
    const state = makeState({
      players: [player(0, hand), player(1)],
      deck: [mermaid],
    });
    const result = reduce(state, {
      kind: 'play-duo',
      cardIds: [hand[3]?.cardId ?? '', hand[4]?.cardId ?? ''],
    });
    expect(result.state.phase).toBe('game-over');
    expect(result.state.winnerSeat).toBe(0);
  });
});
