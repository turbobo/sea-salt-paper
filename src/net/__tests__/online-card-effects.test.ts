import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import { getStarterColor } from '../../core/starter';
import { createGame } from '../../core/engine';
import type { GameState } from '../../core/types';
import type { GameRelay } from '../lan-protocol';
import { createGuestSession, createHostSession } from '../session-adapters';
import type { GuestSession } from '../session-adapters';

let seq = 0;

function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_fx${seq}`, type, color };
}

function baseState(names: string[], seed: number): GameState {
  const base = createGame({ names, seed });
  return {
    ...base,
    phase: 'turn-action',
    currentSeat: 1,
    extraTurns: 0,
    starterReveal: null,
    deck: [],
    discards: [[], []],
    drawnChoices: null,
    pendingCrab: null,
    declared: null,
    lastChance: null,
    lastEffect: null,
    playEvent: null,
    publicPick: null,
    eventLog: [],
  };
}

function withHands(state: GameState, hands: Record<number, CardRef[]>): GameState {
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      hand: hands[player.seat] ?? [],
    })),
  };
}

function setup(state: GameState, seat = 1) {
  const relays: GameRelay[] = [];
  const errors: Array<string | undefined> = [];
  let guest: GuestSession | null = null;
  const names = state.players.map((player) => player.name);
  const host = createHostSession({
    names,
    initialState: state,
    sendToSeat: (_target, relay) => {
      relays.push(relay);
      if (relay.kind === 'view' && guest) {
        guest.applyView(relay.publicState, relay.privateState, {
          rev: relay.rev,
          epoch: relay.epoch,
        });
      }
    },
  });
  const initialView = host.getSeatView(seat);
  if (!initialView) {
    throw new Error('missing guest view');
  }
  guest = createGuestSession({
    initialView,
    sendAction: (action) => {
      errors.push(host.receiveAction(seat, action).error);
    },
  });
  return { host, guest, relays, errors };
}

describe('online card effects', () => {
  it('resolves a crab duo through pile open and pick for a guest', () => {
    const crabs: [CardRef, CardRef] = [card('crab'), card('crab')];
    const base = baseState(['房主', '客人'], 11);
    const state = {
      ...withHands(base, { 1: crabs }),
      deck: [card('fish'), card('shell')],
      discards: [[card('octopus')], [card('shell'), card('fish')]] as [
        CardRef[],
        CardRef[],
      ],
    };
    const { host, guest, errors } = setup(state);

    guest.dispatch({ kind: 'play-duo', cardIds: [crabs[0].cardId, crabs[1].cardId] });
    expect(errors).toEqual([undefined]);
    expect(host.exportState().phase).toBe('pending-crab');
    expect(guest.getView().publicState.phase).toBe('pending-crab');
    expect(guest.getView().privateState.legalActions).toEqual(['crab-open']);
    expect(guest.getView().privateState.crabOptions).toBeNull();

    guest.dispatch({ kind: 'crab-open', pile: 1 });
    expect(errors).toEqual([undefined, undefined]);
    const opened = guest.getView().privateState;
    expect(opened.legalActions).toEqual(['crab-pick']);
    expect(opened.crabOptions?.map((item) => item.cardId)).toEqual(
      state.discards[1].map((item) => item.cardId),
    );

    const top = state.discards[1][1];
    if (!top) {
      throw new Error('missing discard top');
    }
    guest.dispatch({ kind: 'crab-pick', cardId: top.cardId });
    expect(errors).toEqual([undefined, undefined, undefined]);
    expect(host.exportState().phase).toBe('turn-action');
    expect(guest.getView().privateState.hand.map((item) => item.cardId)).toEqual([
      top.cardId,
    ]);
  });

  it('resolves a shark duo and only shares the stolen card with the two parties', () => {
    const duo: [CardRef, CardRef] = [card('shark'), card('swimmer')];
    const stolen = card('shell', 'lightOrange');
    const base = baseState(['房主', '客人'], 12);
    const state = withHands(base, { 0: [stolen], 1: duo });
    const { host, guest, errors } = setup(state);

    guest.dispatch({
      kind: 'play-duo',
      cardIds: [duo[0].cardId, duo[1].cardId],
      targetSeat: 0,
    });
    expect(errors).toEqual([undefined]);
    const next = host.exportState();
    expect(next.players[0]?.hand).toHaveLength(0);
    expect(next.players[1]?.hand.map((item) => item.cardId)).toEqual([stolen.cardId]);
    expect(next.publicPick).toBeNull();
    expect(guest.getView().privateState.lastEffect).toEqual({
      type: 'steal',
      seat: 1,
      card: stolen,
      fromSeat: 0,
    });
    expect(host.getSeatView(0)?.privateState.lastEffect).toEqual({
      type: 'steal',
      seat: 1,
      card: stolen,
      fromSeat: 0,
    });
    expect(host.getSeatView(0)?.publicState.players[1]?.handCount).toBe(1);
  });

  it('does not start a crab phase when both discard piles are empty', () => {
    const crabs: [CardRef, CardRef] = [card('crab'), card('crab')];
    const base = baseState(['房主', '客人'], 19);
    const state = withHands(base, { 1: crabs });
    const { host, guest, errors } = setup(state);

    guest.dispatch({ kind: 'play-duo', cardIds: [crabs[0].cardId, crabs[1].cardId] });
    expect(errors).toEqual([undefined]);
    const next = host.exportState();
    expect(next.phase).toBe('turn-action');
    expect(next.pendingCrab).toBeNull();
    expect(next.playEvent?.effect).toBe('crab-empty');
    expect(guest.getView().privateState.legalActions).toEqual(['end-turn']);
  });

  it('resolves a fish duo as a no-op when the deck is empty', () => {
    const duo: [CardRef, CardRef] = [card('fish'), card('fish')];
    const base = baseState(['房主', '客人'], 20);
    const state = withHands(base, { 1: duo });
    const { host, guest, errors } = setup(state);

    guest.dispatch({ kind: 'play-duo', cardIds: [duo[0].cardId, duo[1].cardId] });
    expect(errors).toEqual([undefined]);
    const next = host.exportState();
    expect(next.phase).toBe('turn-action');
    expect(next.playEvent?.effect).toBe('fish-empty');
    expect(next.lastEffect).toBeNull();
    expect(guest.getView().privateState.hand).toHaveLength(0);
    expect(guest.getView().privateState.legalActions).toEqual(['end-turn']);
  });

  it('resolves a fish duo without exposing the drawn card', () => {
    const duo: [CardRef, CardRef] = [card('fish'), card('fish')];
    const drawn = card('octopus', 'purple');
    const base = baseState(['房主', '客人'], 13);
    const state = {
      ...withHands(base, { 1: duo }),
      deck: [card('shell'), drawn],
    };
    const { host, guest, errors } = setup(state);

    guest.dispatch({ kind: 'play-duo', cardIds: [duo[0].cardId, duo[1].cardId] });
    expect(errors).toEqual([undefined]);
    expect(host.exportState().players[1]?.hand.map((item) => item.cardId)).toContain(
      drawn.cardId,
    );
    expect(guest.getView().privateState.lastEffect).toEqual({
      type: 'fish-draw',
      seat: 1,
      card: drawn,
    });
    expect(host.getSeatView(0)?.privateState.lastEffect).toBeNull();
    expect(host.getSeatView(0)?.publicState.playEvent?.effect).toBe('fish');
  });

  it('ends the game for a guest who draws a fourth mermaid', () => {
    const mermaids = [card('mermaid', 'white'), card('mermaid', 'white'), card('mermaid', 'white')];
    const fourth = card('mermaid', 'white');
    const base = baseState(['房主', '客人'], 14);
    const state = {
      ...withHands(base, { 1: mermaids }),
      phase: 'turn-draw' as const,
      deck: [fourth],
    };
    const { host, guest, errors } = setup(state);

    guest.dispatch({ kind: 'draw-deck' });
    expect(errors).toEqual([undefined]);
    const next = host.exportState();
    expect(next.phase).toBe('game-over');
    expect(next.winnerSeat).toBe(1);
    expect(next.players.every((player) => player.revealed)).toBe(true);
    expect(guest.getView().publicState.phase).toBe('game-over');
    expect(guest.getView().publicState.winnerSeat).toBe(1);
    expect(guest.getView().publicState.players.every((player) => player.revealedHand)).toBe(
      true,
    );
    expect(guest.getView().privateState.legalActions).toEqual([]);
  });

  it('keeps last-chance turns and declarations consistent for guests', () => {
    const points = [
      card('octopus'),
      card('octopus'),
      card('octopus'),
      card('octopus'),
    ];
    const boats: [CardRef, CardRef] = [card('boat'), card('boat')];
    const base = baseState(['房主', '客人', '第三人'], 15);
    const state = {
      ...withHands(base, { 0: [card('fish')], 1: points, 2: boats }),
      deck: [card('crab')],
      discards: [[card('crab')], []] as [CardRef[], CardRef[]],
    };
    const { host, guest, errors } = setup(state);

    guest.dispatch({ kind: 'declare', mode: 'last-chance' });
    expect(errors).toEqual([undefined]);
    const declared = host.exportState();
    expect(declared.phase).toBe('turn-draw');
    expect(declared.currentSeat).toBe(2);
    expect(declared.lastChance?.pendingSeats).toEqual([2, 0]);
    expect(declared.players[1]?.revealed).toBe(true);
    expect(declared.players[1]?.protected).toBe(true);
    expect(guest.getView().publicState.declared?.seat).toBe(1);
    expect(guest.getView().publicState.lastChancePendingSeats).toEqual([2, 0]);
    expect(guest.getView().privateState.legalActions).toEqual([]);

    const third = host.getSeatView(2);
    if (!third) {
      throw new Error('missing third-seat view');
    }
    expect(third.privateState.legalActions).toContain('draw-deck');
    expect(third.privateState.legalActions).not.toContain('declare');

    const drawResult = host.receiveAction(2, { kind: 'draw-deck' });
    expect(drawResult.error).toBeUndefined();
    expect(host.exportState().phase).toBe('turn-action');
    expect(host.getSeatView(2)?.privateState.legalActions).toContain('play-duo');

    const boatResult = host.receiveAction(2, {
      kind: 'play-duo',
      cardIds: [boats[0].cardId, boats[1].cardId],
    });
    expect(boatResult.error).toBeUndefined();
    const afterBoat = host.exportState();
    expect(afterBoat.extraTurns).toBe(0);
    expect(afterBoat.playEvent?.effect).toBe('boat-no-extra');
    expect(host.getSeatView(2)?.privateState.legalActions).not.toContain('draw-deck');
  });

  it('keeps draw-two-then-keep as a complete guest action', () => {
    const shell = card('shell', 'lightOrange');
    const fish = card('fish', 'yellow');
    const base = baseState(['房主', '客人'], 16);
    const state = {
      ...base,
      phase: 'turn-draw' as const,
      deck: [shell, fish],
    };
    const { host, guest, errors } = setup(state);

    guest.dispatch({ kind: 'draw-deck' });
    expect(errors).toEqual([undefined]);
    expect(host.exportState().phase).toBe('turn-choice');
    expect(guest.getView().privateState.legalActions).toEqual(['choose-keep']);
    expect(guest.getView().privateState.drawnChoices).toHaveLength(2);

    guest.dispatch({ kind: 'choose-keep', cardId: shell.cardId, pile: 0 });
    expect(errors).toEqual([undefined, undefined]);
    expect(host.exportState().phase).toBe('turn-action');
    expect(guest.getView().privateState.hand.map((item) => item.cardId)).toEqual([
      shell.cardId,
    ]);
    expect(host.exportState().discards[0].map((item) => item.cardId)).toEqual([
      fish.cardId,
    ]);
  });

  it('lets a guest confirm the starter reveal', () => {
    const base = baseState(['房主', '客人'], 17);
    const state = {
      ...base,
      phase: 'turn-draw' as const,
      currentSeat: 1,
      starterReveal: { seat: 1, color: getStarterColor(1) },
      deck: [card('shell'), card('fish')],
    };
    const { host, guest, errors } = setup(state);

    expect(guest.getView().privateState.legalActions).toEqual(['confirm-starter']);
    guest.dispatch({ kind: 'confirm-starter' });
    expect(errors).toEqual([undefined]);
    expect(host.exportState().starterReveal).toBeNull();
    expect(guest.getView().privateState.legalActions).toContain('draw-deck');
  });

  it('lets a guest mark ready at round end', () => {
    const base = baseState(['房主', '客人'], 18);
    const state = {
      ...base,
      phase: 'round-end' as const,
      currentSeat: 1,
    };
    const { host, guest, errors } = setup(state);

    expect(guest.getView().privateState.legalActions).toEqual(['ready']);
    guest.dispatch({ kind: 'ready', seat: 1 });
    expect(errors).toEqual([undefined]);
    expect(host.exportState().readySeats).toEqual([1]);
    expect(guest.getView().publicState.readySeats).toEqual([1]);
  });
});
  it('lets a guest victim seal a steal ritual with a stale order', () => {
    const victimHand = [card('crab'), card('shell'), card('octopus')];
    const base = baseState(['房主', '客人'], 31);
    const stale = {
      ...withHands(base, { 1: victimHand }),
      phase: 'pending-steal' as const,
      currentSeat: 0,
      pendingSteal: {
        thiefSeat: 0,
        victimSeat: 1,
        stage: 'arrange' as const,
        order: [0, 1, 2],
        orderVersion: 0,
        selectedSlot: null,
        deadlineAt: Date.now() + 60_000,
        reveal: 'veil' as const,
      },
    };
    const { host, guest, errors } = setup(stale);

    guest.dispatch({ kind: 'steal-ready', seat: 1, order: [0, 0, 0] });
    expect(errors).toEqual([undefined]);
    expect(host.exportState().pendingSteal?.stage).toBe('choose');
    expect(guest.getView().publicState.pendingSteal?.stage).toBe('choose');

    const pick = host.receiveAction(0, { kind: 'steal-pick', seat: 0, slot: 2 });
    expect(pick.error).toBeUndefined();
    const confirm = host.receiveAction(0, { kind: 'steal-confirm', seat: 0, slot: 2 });
    expect(confirm.error).toBeUndefined();
    expect(guest.getView().publicState.pendingSteal).toBeNull();
    expect(guest.getView().privateState.hand.map((item) => item.cardId)).toEqual([
      victimHand[0]?.cardId,
      victimHand[1]?.cardId,
    ]);
  });
