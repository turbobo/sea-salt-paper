import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../cards';
import { createGame, getLegalActions, reduce } from '../engine';
import { scoreCards } from '../scoring';
import type { GameState, PepperState, PlayerState } from '../types';

let seq = 0;

function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_x${seq}`, type, color };
}

function player(seat: number, hand: CardRef[] = [], table: CardRef[] = []): PlayerState {
  return {
    seat,
    name: `P${seat}`,
    hand,
    table,
    tableGroups: [],
    score: 0,
    connected: true,
    revealed: false,
    protected: false,
    coralShells: 0,
    starfishTrios: 0,
    jellyfishLocked: false,
  };
}

function pepper(active: PepperState['active'], owners: PepperState['owners'] = [null, null]): PepperState {
  return {
    active,
    deck: [],
    discard: [],
    owners: [...owners],
    pendingChoice: null,
    lastAward: null,
  };
}

function makeState(overrides: Partial<GameState> = {}): GameState {
  const players = overrides.players ?? [player(0), player(1)];
  return {
    round: 1,
    rules: { extraSalt: true, extraPepper: true },
    pepper: pepper(null),
    phase: 'turn-action',
    deck: [],
    discards: [[], []],
    players,
    currentSeat: 0,
    extraTurns: 0,
    rngState: 12345,
    drawnChoices: null,
    pendingCrab: null,
    pendingLobster: null,
    pendingRodeo: null,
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

describe('Extra Salt / Extra Pepper', () => {
  it('adds expansion cards and 12 event cards only in Extra mode', () => {
    const base = createGame({ names: ['A', 'B'], seed: 1 });
    expect(base.deck).toHaveLength(56);
    expect(base.pepper).toBeNull();

    const extra = createGame({
      names: ['A', 'B'],
      seed: 1,
      rules: { extraSalt: true, extraPepper: true },
    });
    expect(extra.deck).toHaveLength(64);
    expect(extra.pepper?.deck).toHaveLength(11);
    expect(extra.pepper?.active).toBeTruthy();
  });

  it('lobster + crab picks one of the top five deck cards', () => {
    const lobster = card('lobster', 'orange');
    const crab = card('crab');
    const deck = Array.from({ length: 6 }, () => card('fish', 'green'));
    const state = makeState({
      players: [player(0, [lobster, crab]), player(1)],
      deck,
    });
    const played = reduce(state, { kind: 'play-duo', cardIds: [lobster.cardId, crab.cardId] });
    expect(played.error).toBeUndefined();
    expect(played.state.phase).toBe('pending-lobster');
    expect(played.state.pendingLobster?.options).toHaveLength(5);
    const picked = played.state.pendingLobster?.options[3];
    expect(picked).toBeTruthy();
    if (!picked) {
      return;
    }
    const resolved = reduce(played.state, { kind: 'lobster-pick', cardId: picked.cardId });
    expect(resolved.error).toBeUndefined();
    expect(resolved.state.phase).toBe('turn-action');
    expect(resolved.state.players[0]?.hand.some((item) => item.cardId === picked.cardId)).toBe(true);
    expect(resolved.state.deck).toHaveLength(5);
  });

  it('jellyfish + swimmer locks opponents to one deck draw without duos', () => {
    const jellyfish = card('jellyfish', 'pink');
    const swimmer = card('swimmer');
    const state = makeState({
      players: [player(0, [jellyfish, swimmer]), player(1, [card('crab'), card('crab')])],
      deck: [card('fish'), card('fish')],
    });
    const played = reduce(state, { kind: 'play-duo', cardIds: [jellyfish.cardId, swimmer.cardId] });
    expect(played.error).toBeUndefined();
    expect(played.state.players[1]?.jellyfishLocked).toBe(true);
    const next = reduce(played.state, { kind: 'end-turn' });
    expect(next.error).toBeUndefined();
    expect(next.state.currentSeat).toBe(1);
    expect(getLegalActions(next.state, 1)).toEqual(['draw-deck', 'draw-deck'].slice(0, 1));
    const drawn = reduce(next.state, { kind: 'draw-deck' });
    expect(drawn.error).toBeUndefined();
    expect(drawn.state.phase).toBe('turn-action');
    expect(drawn.state.players[1]?.hand).toHaveLength(3);
    expect(drawn.state.players[1]?.jellyfishLocked).toBe(true);
  });

  it('starfish trio cancels the duo effect and adds two points', () => {
    const boats = [card('boat'), card('boat')];
    const starfish = card('starfish', 'yellow');
    const state = makeState({ players: [player(0, [...boats, starfish]), player(1)] });
    const played = reduce(state, {
      kind: 'play-trio',
      cardIds: [boats[0]?.cardId ?? '', boats[1]?.cardId ?? '', starfish.cardId],
    });
    expect(played.error).toBeUndefined();
    expect(played.state.extraTurns).toBe(0);
    expect(played.state.players[0]?.starfishTrios).toBe(1);
    const score = scoreCards(played.state.players[0]?.table ?? [], {
      starfishTrioBonus: 1,
    });
    expect(score.pairs).toBe(1);
    expect(score.starfish).toBe(2);
  });

  it('seahorse and pepper modifiers change scoring', () => {
    const shell = card('shell');
    const seahorse = card('seahorse', 'green');
    expect(scoreCards([shell]).collection).toBe(0);
    expect(scoreCards([shell, seahorse], { seahorse: true }).collection).toBe(2);
    expect(scoreCards([shell, shell], { shellDouble: true }).collection).toBe(4);
    expect(scoreCards([card('octopus'), card('octopus')], { octopusOne: true }).collection).toBe(2);
  });

  it('water rodeo swaps a swimmer pair card with an opponent', () => {
    const swimmers = [card('swimmer'), card('swimmer')];
    const mine = card('crab');
    const theirs = card('shell');
    const state = makeState({
      pepper: pepper('water-rodeo'),
      players: [player(0, [...swimmers, mine]), player(1, [theirs])],
    });
    const played = reduce(state, {
      kind: 'play-duo',
      cardIds: [swimmers[0]?.cardId ?? '', swimmers[1]?.cardId ?? ''],
      targetSeat: 1,
    });
    expect(played.error).toBeUndefined();
    expect(played.state.phase).toBe('pending-rodeo');
    const swapped = reduce(played.state, {
      kind: 'rodeo-swap',
      cardId: mine.cardId,
      targetCardId: theirs.cardId,
    });
    expect(swapped.error).toBeUndefined();
    expect(swapped.state.phase).toBe('turn-action');
    expect(swapped.state.players[0]?.hand.some((item) => item.cardId === theirs.cardId)).toBe(true);
    expect(swapped.state.players[1]?.hand.some((item) => item.cardId === mine.cardId)).toBe(true);
    expect(scoreCards(played.state.players[0]?.table ?? [], { waterRodeo: true }).pairs).toBe(1);
  });

  it('water rodeo shark pair steals a played pair without triggering it', () => {
    const sharks = [card('shark'), card('shark')];
    const group = [card('crab'), card('crab')];
    const target = player(1, [], group);
    target.tableGroups = [group.map((item) => item.cardId)];
    const state = makeState({
      pepper: pepper('water-rodeo'),
      players: [player(0, sharks), target],
    });
    const played = reduce(state, {
      kind: 'play-duo',
      cardIds: [sharks[0]?.cardId ?? '', sharks[1]?.cardId ?? ''],
      targetSeat: 1,
    });
    expect(played.error).toBeUndefined();
    expect(played.state.phase).toBe('pending-rodeo');
    const stolen = reduce(played.state, { kind: 'rodeo-steal', groupIndex: 0 });
    expect(stolen.error).toBeUndefined();
    expect(stolen.state.players[0]?.table).toHaveLength(4);
    expect(
      stolen.state.players[0]?.table.some((item) => item.cardId === group[0]?.cardId),
    ).toBe(true);
    expect(stolen.state.players[1]?.table).toHaveLength(0);
    expect(stolen.state.phase).toBe('turn-action');
  });

  it('angelfish forces taking one of two same-colored discard tops', () => {
    const topA = card('crab', 'green');
    const topB = card('fish', 'green');
    const state = makeState({
      pepper: pepper('angelfish'),
      players: [player(0), player(1)],
      deck: [card('shell')],
      discards: [[topA], [topB]],
    });
    const ended = reduce(state, { kind: 'end-turn' });
    expect(ended.error).toBeUndefined();
    expect(ended.state.phase).toBe('pending-angelfish');
    expect(ended.state.currentSeat).toBe(0);
    const taken = reduce(ended.state, { kind: 'angelfish-take', pile: 1 });
    expect(taken.error).toBeUndefined();
    expect(taken.state.players[0]?.hand[0]?.cardId).toBe(topB.cardId);
    expect(taken.state.currentSeat).toBe(1);
  });

  it('dolphins draws a replacement when a collector is discarded', () => {
    const keep = card('crab');
    const discard = card('shell');
    const bonus = card('octopus');
    const state = makeState({
      pepper: pepper('dolphins'),
      players: [player(0), player(1)],
      phase: 'turn-choice',
      drawnChoices: [keep, discard],
      deck: [bonus],
    });
    const result = reduce(state, { kind: 'choose-keep', cardId: keep.cardId, pile: 0 });
    expect(result.error).toBeUndefined();
    expect(result.state.players[0]?.hand).toHaveLength(2);
    expect(result.state.players[0]?.hand.some((item) => item.cardId === bonus.cardId)).toBe(true);
    expect(result.state.lastEffect?.type).toBe('dolphin-draw');
  });

  it('coral reef shield blocks jellyfish and shark attacks', () => {
    const shell = card('shell');
    const state = makeState({
      pepper: pepper('coral-reef'),
      players: [player(0, [shell]), player(1, [card('crab')])],
    });
    const placed = reduce(state, { kind: 'coral-shell', cardId: shell.cardId });
    expect(placed.error).toBeUndefined();
    expect(placed.state.players[0]?.coralShells).toBe(1);
    const baseP0 = placed.state.players[0]!;
    const baseP1 = placed.state.players[1]!;

    const jellyfish = card('jellyfish', 'pink');
    const swimmer = card('swimmer');
    const jellyfishAttack = reduce(
      {
        ...placed.state,
        players: [
          { ...baseP0, hand: [jellyfish, swimmer], coralShells: 0 },
          { ...baseP1, coralShells: 1 },
        ],
        currentSeat: 0,
        phase: 'turn-action' as const,
      },
      { kind: 'play-duo', cardIds: [jellyfish.cardId, swimmer.cardId] },
    );
    expect(jellyfishAttack.error).toBeUndefined();
    expect(jellyfishAttack.state.players[1]?.jellyfishLocked).toBe(false);

    const shark = card('shark');
    const swimmer2 = card('swimmer');
    const sharkAttack = reduce(
      {
        ...placed.state,
        pepper: pepper('water-rodeo'),
        players: [
          { ...baseP0, hand: [shark, swimmer2], table: [], coralShells: 0 },
          { ...baseP1, hand: [card('crab')], coralShells: 1 },
        ],
        currentSeat: 0,
        phase: 'turn-action' as const,
      },
      { kind: 'play-duo', cardIds: [shark.cardId, swimmer2.cardId] },
    );
    expect(sharkAttack.error).toBeUndefined();
    expect(sharkAttack.state.playEvent?.effect).toBe('steal-none');
  });

  it('diodon fish forbids STOP but allows LAST CHANCE', () => {
    const state = makeState({
      pepper: pepper('diodon-fish'),
      players: [
        player(0, [
          card('shell'),
          card('shell'),
          card('shell'),
          card('shell'),
          card('shell'),
        ]),
        player(1),
      ],
    });
    const stopped = reduce(state, { kind: 'declare', mode: 'stop' });
    expect(stopped.error).toContain('河豚');
    const lastChance = reduce(state, { kind: 'declare', mode: 'last-chance' });
    expect(lastChance.error).toBeUndefined();
    expect(lastChance.state.lastChance?.declarerSeat).toBe(0);
  });

  it('hermit crab takes one card from each discard pile', () => {
    const crabs = [card('crab'), card('crab')];
    const pileA = [card('shell'), card('fish', 'green')];
    const pileB = [card('boat'), card('octopus', 'purple')];
    const state = makeState({
      pepper: pepper('hermit-crab'),
      players: [player(0, crabs), player(1)],
      discards: [pileA, pileB],
    });
    const played = reduce(state, { kind: 'play-duo', cardIds: [crabs[0]?.cardId ?? '', crabs[1]?.cardId ?? ''] });
    expect(played.state.phase).toBe('pending-crab');
    expect(played.state.pendingCrab?.bothPiles).toBe(true);
    const opened = reduce(played.state, { kind: 'crab-open', pile: 0 });
    const first = reduce(opened.state, { kind: 'crab-pick', cardId: pileA[0]?.cardId ?? '' });
    expect(first.state.pendingCrab?.pickedFirst).toBe(true);
    expect(first.state.pendingCrab?.pileIndex).toBeNull();
    const secondOpen = reduce(first.state, { kind: 'crab-open', pile: 1 });
    expect(secondOpen.error).toBeUndefined();
    const second = reduce(secondOpen.state, { kind: 'crab-pick', cardId: pileB[0]?.cardId ?? '' });
    expect(second.error).toBeUndefined();
    expect(second.state.pendingCrab).toBeNull();
    expect(second.state.players[0]?.hand).toHaveLength(2);
  });

  it('awards the active pepper event to the highest score', () => {
    const state = makeState({
      pepper: pepper('kraken'),
      players: [
        player(0, [card('shell'), card('shell'), card('shell'), card('shell'), card('shell')]),
        player(1, [card('crab')]),
      ],
    });
    const result = reduce(state, { kind: 'declare', mode: 'stop' });
    expect(result.error).toBeUndefined();
    expect(result.state.phase).toBe('round-end');
    expect(result.state.pepper?.owners[0]).toBe('kraken');
    expect(result.state.pepper?.lastAward).toEqual({ eventId: 'kraken', seat: 0 });
  });

  it('discards the event when highest scores tie', () => {
    const state = makeState({
      pepper: pepper('kraken'),
      players: [
        player(0, [card('shell'), card('shell'), card('shell'), card('shell'), card('shell')]),
        { ...player(1), score: 8 },
      ],
    });
    const result = reduce(state, { kind: 'declare', mode: 'stop' });
    expect(result.error).toBeUndefined();
    expect(result.state.pepper?.owners[0]).toBeNull();
    expect(result.state.pepper?.discard).toContain('kraken');
    expect(result.state.pepper?.lastAward).toEqual({ eventId: 'kraken', seat: null });
  });

  it('offers a keep choice when a player already owns an event', () => {
    const state = makeState({
      pepper: pepper('kraken', ['tornado', null]),
      players: [
        player(0, [card('shell'), card('shell'), card('shell'), card('shell'), card('shell')]),
        player(1),
      ],
    });
    const result = reduce(state, { kind: 'declare', mode: 'stop' });
    expect(result.error).toBeUndefined();
    expect(result.state.pepper?.pendingChoice?.seat).toBe(0);
    const choice = reduce(result.state, { kind: 'pepper-keep', eventId: 'kraken' });
    expect(choice.error).toBeUndefined();
    expect(choice.state.pepper?.owners[0]).toBe('kraken');
    expect(choice.state.pepper?.discard).toContain('tornado');
    expect(choice.state.pepper?.pendingChoice).toBeNull();
  });
});

describe('pepper deck privacy', () => {
  it('is not exposed in public state', async () => {
    const { toPublicState } = await import('../../net/protocol');
    const game = createGame({
      names: ['A', 'B'],
      seed: 3,
      rules: { extraSalt: true, extraPepper: true },
    });
    const view = toPublicState(game);
    expect(view.pepper?.deck).toEqual([]);
    expect(view.pepper?.active).toBe(game.pepper?.active);
  });
});