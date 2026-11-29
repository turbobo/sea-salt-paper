import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardColor, CardRef, CardType } from '../cards';
import { getLegalActions, reduce } from '../engine';
import { getAutoAction, getAutoPilotSeat, getStealTimeoutAction, needsAutoPilot } from '../../net/auto-pilot';
import { toPrivateState, toPublicState } from '../../net/protocol';
import { createHotseatSession } from '../../net/game-session';
import { createHostSession } from '../../net/session-adapters';
import type { GameState, PlayerState } from '../types';

let seq = 0;
function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_s${seq}`, type, color };
}
function player(seat: number, hand: CardRef[] = [], connected = true): PlayerState {
  return {
    seat,
    name: `P${seat}`,
    hand,
    table: [],
    tableGroups: [],
    score: 0,
    connected,
    revealed: false,
    protected: false,
    coralShells: 0,
    starfishTrios: 0,
    jellyfishLocked: false,
  };
}
function makeState(overrides: Partial<GameState> = {}): GameState {
  return {
    round: 1,
    rules: { extraSalt: false, extraPepper: false, stealMode: 'veil' },
    pepper: null,
    phase: 'turn-action',
    deck: [],
    discards: [[], []],
    players: [],
    currentSeat: 0,
    extraTurns: 0,
    rngState: 12345,
    drawnChoices: null,
    pendingCrab: null,
    pendingLobster: null,
    pendingRodeo: null,
    pendingSteal: null,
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
function startRitual() {
  const sharks = [card('shark'), card('swimmer')];
  const victimHand = [card('crab'), card('shell'), card('octopus'), card('mermaid')];
  const state = makeState({
    players: [player(0, sharks), player(1, victimHand)],
  });
  const played = reduce(state, {
    kind: 'play-duo',
    cardIds: [sharks[0]!.cardId, sharks[1]!.cardId],
    targetSeat: 1,
  });
  expect(played.error).toBeUndefined();
  return { played: played.state, victimHand };
}

describe('steal ritual engine', () => {
  it('enters arrange and keeps the victim hand out of public state', () => {
    const { played, victimHand } = startRitual();
    expect(played.phase).toBe('pending-steal');
    expect(played.pendingSteal?.stage).toBe('arrange');
    expect(played.pendingSteal?.victimSeat).toBe(1);
    expect(played.pendingSteal?.order).toEqual([0, 1, 2, 3]);
    expect(played.pendingSteal?.orderVersion).toBe(0);
    const view = toPublicState(played);
    expect(view.pendingSteal?.order).toEqual([0, 1, 2, 3]);
    expect(view.pendingSteal?.orderVersion).toBe(0);
    expect(JSON.stringify(view)).not.toContain(victimHand[0]!.cardId);
    expect(toPrivateState(played, 1).hand).toHaveLength(4);
    expect(toPrivateState(played, 0).stealHand).toBeNull();
  });

  it('lets the victim preview and seal, then the thief pick and confirm', () => {
    const { played, victimHand } = startRitual();
    const preview = reduce(played, {
      kind: 'steal-preview',
      seat: 1,
      order: [3, 1, 0, 2],
    });
    expect(preview.error).toBeUndefined();
    expect(preview.state.pendingSteal?.order).toEqual([3, 1, 0, 2]);
    expect(preview.state.pendingSteal?.orderVersion).toBe(1);
    const same = reduce(preview.state, {
      kind: 'steal-preview',
      seat: 1,
      order: [3, 1, 0, 2],
    });
    expect(same.state.pendingSteal?.orderVersion).toBe(1);

    const ready = reduce(preview.state, {
      kind: 'steal-ready',
      seat: 1,
      order: [3, 1, 0, 2],
    });
    expect(ready.error).toBeUndefined();
    expect(ready.state.pendingSteal?.stage).toBe('choose');
    expect(ready.state.pendingSteal?.orderVersion).toBe(1);
    expect(ready.state.phase).toBe('pending-steal');

    const picked = reduce(ready.state, { kind: 'steal-pick', seat: 0, slot: 1 });
    expect(picked.error).toBeUndefined();
    expect(picked.state.pendingSteal?.selectedSlot).toBe(1);

    const confirmed = reduce(picked.state, { kind: 'steal-confirm', seat: 0, slot: 1 });
    expect(confirmed.error).toBeUndefined();
    expect(confirmed.state.phase).toBe('turn-action');
    expect(confirmed.state.pendingSteal).toBeNull();
    // order slot 1 = original hand index 1 = shell
    expect(confirmed.state.players[0]?.hand.some((item) => item.cardId === victimHand[1]?.cardId)).toBe(true);
    expect(confirmed.state.players[1]?.hand).toHaveLength(3);
    expect(confirmed.state.lastEffect?.type).toBe('steal');
    expect(confirmed.state.privateEvents).toHaveLength(1);
  });

  it('accepts a stale seal order and still rejects non-participants', () => {
    const { played } = startRitual();
    const sealed = reduce(played, { kind: 'steal-ready', seat: 1, order: [0, 0, 1, 2] });
    expect(sealed.error).toBeUndefined();
    expect(sealed.state.pendingSteal?.stage).toBe('choose');
    expect(sealed.state.pendingSteal?.order).toEqual(played.pendingSteal?.order);
    expect(
      reduce(played, { kind: 'steal-ready', seat: 0, order: [0, 1, 2, 3] }).error,
    ).toBeTruthy();
    expect(
      reduce(played, { kind: 'steal-preview', seat: 0, order: [0, 1, 2, 3] }).error,
    ).toBeTruthy();
  });

  it('exposes victim hand to the thief only in open mode', () => {
    const state = makeState({
      rules: { extraSalt: false, extraPepper: false, stealMode: 'open' },
      players: [player(0, [card('shark'), card('swimmer')]), player(1, [card('octopus'), card('shell')])],
    });
    const played = reduce(state, {
      kind: 'play-duo',
      cardIds: [state.players[0]!.hand[0]!.cardId, state.players[0]!.hand[1]!.cardId],
      targetSeat: 1,
    });
    expect(played.error).toBeUndefined();
    expect(played.state.pendingSteal?.reveal).toBe('open');
    expect(toPrivateState(played.state, 0).stealHand?.map((item) => item.type)).toEqual([
      'octopus',
      'shell',
    ]);
    expect(toPublicState(played.state).players[1]?.revealedHand).toBeNull();
  });

  it('routes timeout auto-actions by stage', () => {
    const { played } = startRitual();
    expect(getAutoPilotSeat(played)).toBe(1);
    expect(needsAutoPilot(played)).toBe(false);
    const offline = {
      ...played,
      players: played.players.map((item, index) =>
        index === 1 ? { ...item, connected: false } : item,
      ),
    };
    expect(needsAutoPilot(offline)).toBe(true);
    expect(getAutoAction(offline)).toMatchObject({ kind: 'steal-ready', seat: 1 });
    expect(getStealTimeoutAction(played)).toMatchObject({ kind: 'steal-ready', seat: 1 });
    const choose = reduce(played, {
      kind: 'steal-ready',
      seat: 1,
      order: [0, 1, 2, 3],
    });
    expect(getAutoPilotSeat(choose.state)).toBe(0);
    expect(getAutoAction(choose.state)).toMatchObject({ kind: 'steal-confirm', seat: 0 });
    expect(getStealTimeoutAction(choose.state)).toMatchObject({ kind: 'steal-confirm', seat: 0 });
  });

  it('emotes only from the two participants', () => {
    const { played } = startRitual();
    const emote = reduce(played, { kind: 'steal-emote', seat: 1, emoji: '😅' });
    expect(emote.error).toBeUndefined();
    expect(emote.state.emojiEvent?.seat).toBe(1);
    expect(reduce(played, { kind: 'steal-emote', seat: 2, emoji: '😅' }).error).toBeTruthy();
    expect(getLegalActions(played, 1).includes('steal-emote')).toBe(true);
    expect(getLegalActions(played, 0)).toEqual(['steal-emote']);
  });
});


describe('hotseat steal ritual view and timers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('switches the visible seat from victim to thief and resolves', () => {
    const { played } = startRitual();
    const session = createHotseatSession(['P0', 'P1'], { initialState: played });
    expect(session.getView().privateState.seat).toBe(1);
    const ready = session.dispatch({
      kind: 'steal-ready',
      seat: 1,
      order: played.pendingSteal?.order ?? [0, 1, 2, 3],
    });
    expect(ready.error).toBeUndefined();
    expect(session.getView().privateState.seat).toBe(0);
    const picked = session.dispatch({ kind: 'steal-pick', seat: 0, slot: 0 });
    expect(picked.error).toBeUndefined();
    const confirmed = session.dispatch({ kind: 'steal-confirm', seat: 0, slot: 0 });
    expect(confirmed.error).toBeUndefined();
    expect(session.getView().publicState.pendingSteal).toBeNull();
  });

  it('auto seals and auto confirms at the ritual deadlines', () => {
    const { played } = startRitual();
    const session = createHotseatSession(['P0', 'P1'], { initialState: played });
    vi.advanceTimersByTime(18_100);
    expect(session.getView().publicState.pendingSteal?.stage).toBe('choose');
    vi.advanceTimersByTime(18_100);
    expect(session.getView().publicState.pendingSteal).toBeNull();
  });

  it('host timer also resolves the ritual for connected idle players', () => {
    const { played } = startRitual();
    const host = createHostSession({
      names: ['P0', 'P1'],
      initialState: played,
      sendToSeat: () => {},
    });
    vi.advanceTimersByTime(18_100);
    expect(host.getView().publicState.pendingSteal?.stage).toBe('choose');
    vi.advanceTimersByTime(18_100);
    expect(host.getView().publicState.pendingSteal).toBeNull();
  });
});
