import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, type CardRef } from '../../core/cards';
import { createGame, reduce } from '../../core/engine';
import { createSoloSession } from '../solo-session';

function shells(count: number): CardRef[] {
  return CARDS.filter((card) => card.type === 'shell')
    .slice(0, count)
    .map((card) => ({ ...card }));
}

describe('solo session', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('applies Extra rules and keeps them across restarts', () => {
    const rules = { extraSalt: true, extraPepper: true, stealMode: 'veil' as const };
    const session = createSoloSession({ humanName: '你', botCount: 1, rules });
    expect(session.getView().publicState.rules).toMatchObject(rules);
    session.restart?.();
    expect(session.getView().publicState.rules).toMatchObject(rules);
  });

  it('keeps the human seat fixed while bots take their turn', () => {
    const state = createGame({
      names: ['你', '阿福'],
      seed: 1,
      starterSeat: 0,
    });
    const session = createSoloSession({
      humanName: '你',
      botCount: 1,
      initialState: state,
      botDelayMs: 10,
      botRandom: () => 0.5,
    });
    const unsubscribe = session.subscribe(() => undefined);

    expect(session.requiresHandoff).toBe(false);
    expect(session.getView().privateState.seat).toBe(0);
    expect(session.getView().local?.botSeats).toEqual([1]);

    session.dispatch({ kind: 'confirm-starter' });
    session.dispatch({ kind: 'draw-deck' });
    const choice = session.getView().privateState.drawnChoices?.[0];
    expect(choice).toBeTruthy();
    if (!choice) {
      unsubscribe();
      return;
    }
    session.dispatch({ kind: 'choose-keep', cardId: choice.cardId, pile: 0 });
    session.dispatch({ kind: 'end-turn' });

    expect(session.getView().publicState.currentSeat).toBe(1);
    expect(session.getView().privateState.seat).toBe(0);
    expect(session.getView().local?.thinkingSeat).toBe(1);
    expect(session.dispatch({ kind: 'draw-deck' }).error).toBe('wait for your turn');

    vi.advanceTimersByTime(500);

    expect(session.getView().privateState.seat).toBe(0);
    expect(session.getView().publicState.currentSeat).toBe(0);
    unsubscribe();
  });

  it('auto-readies bots in round end but leaves the human ready action', () => {
    const base = createGame({
      names: ['你', '阿福', '小美'],
      seed: 99,
      starterSeat: 0,
    });
    const actionState = {
      ...base,
      phase: 'turn-action' as const,
      currentSeat: 0,
      players: base.players.map((player, index) =>
        index === 0 ? { ...player, hand: shells(5) } : player,
      ),
    };
    const ended = reduce(actionState, { kind: 'declare', mode: 'stop' });
    expect(ended.error).toBeUndefined();
    expect(ended.state.phase).toBe('round-end');

    const session = createSoloSession({
      humanName: '你',
      botCount: 2,
      initialState: ended.state,
      readyDelayMs: 10,
    });
    const unsubscribe = session.subscribe(() => undefined);
    vi.advanceTimersByTime(30);

    expect(session.getView().publicState.readySeats).toEqual([1, 2]);
    expect(session.getView().publicState.readySeats).not.toContain(0);

    session.dispatch({ kind: 'ready', seat: 99 });
    expect(session.getView().publicState.readySeats).toEqual([1, 2, 0]);
    unsubscribe();
  });

  it('lets the human send an emoji while a bot is thinking', () => {
    const state = createGame({
      names: ['你', '阿福'],
      seed: 5,
      starterSeat: 1,
    });
    const session = createSoloSession({
      humanName: '你',
      botCount: 1,
      initialState: state,
      botDelayMs: 1000,
    });
    const unsubscribe = session.subscribe(() => undefined);

    expect(session.getView().local?.thinkingSeat).toBe(1);
    expect(session.dispatch({ kind: 'send-emoji', emoji: '🌊' }).error).toBeUndefined();
    expect(session.getView().publicState.emojiEvent?.seat).toBe(0);

    unsubscribe();
  });

  it('restarts a solo game from a clean round', () => {
    const session = createSoloSession({
      humanName: '你',
      botCount: 2,
      seed: 42,
    });
    session.restart?.();
    const view = session.getView();
    expect(view.publicState.round).toBe(1);
    expect(view.publicState.currentSeat).toBeGreaterThanOrEqual(0);
    expect(view.privateState.seat).toBe(0);
  });
});
