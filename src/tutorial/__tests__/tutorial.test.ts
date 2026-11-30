import { describe, expect, it } from 'vitest';
import { getLegalActions, reduce } from '../../core/engine';
import { scoreCards } from '../../core/scoring';
import { getTutorialActionError } from '../controller';
import { buildTutorialState } from '../state';
import { getStealLessonActionError } from '../steal-controller';
import { buildStealTutorialState } from '../steal-state';

describe('tutorial fixed state', () => {
  it('starts at six points with a fish pair and a deterministic draw', () => {
    const initial = buildTutorialState();
    const human = initial.players[0];
    if (!human) {
      throw new Error('missing human seat');
    }

    expect(initial.starterReveal).toBeNull();
    expect(initial.currentSeat).toBe(0);
    expect(initial.phase).toBe('turn-draw');
    expect(human.hand).toHaveLength(6);
    expect(human.hand.filter((card) => card.type === 'fish')).toHaveLength(2);
    expect(scoreCards(human.hand).cardPoints).toBe(6);

    const drawn = reduce(initial, { kind: 'draw-deck' });
    expect(drawn.error).toBeUndefined();
    expect(drawn.state.phase).toBe('turn-choice');
    expect(drawn.state.drawnChoices).toHaveLength(2);

    const keep = drawn.state.drawnChoices?.[0];
    const discard = drawn.state.drawnChoices?.[1];
    if (!keep || !discard) {
      throw new Error('missing draw choices');
    }

    const kept = reduce(drawn.state, {
      kind: 'choose-keep',
      cardId: keep.cardId,
      pile: 0,
    });
    expect(kept.error).toBeUndefined();
    expect(kept.state.phase).toBe('turn-action');
    const keptHuman = kept.state.players[0];
    if (!keptHuman) {
      throw new Error('missing human seat after draw');
    }
    expect(scoreCards(keptHuman.hand).cardPoints).toBe(6);

    const fish = keptHuman.hand.filter((card) => card.type === 'fish');
    expect(fish).toHaveLength(2);
    if (!fish[0] || !fish[1]) {
      throw new Error('missing fish pair');
    }

    const paired = reduce(kept.state, {
      kind: 'play-duo',
      cardIds: [fish[0].cardId, fish[1].cardId],
    });
    expect(paired.error).toBeUndefined();
    const pairedHuman = paired.state.players[0];
    if (!pairedHuman) {
      throw new Error('missing human seat after pair');
    }
    expect(pairedHuman.hand.some((card) => card.type === 'penguin')).toBe(true);
    expect(
      scoreCards([...pairedHuman.hand, ...pairedHuman.table]).cardPoints,
    ).toBe(7);
    expect(getLegalActions(paired.state, 0)).toContain('declare');

    const declared = reduce(paired.state, { kind: 'declare', mode: 'stop' });
    expect(declared.error).toBeUndefined();
    expect(declared.state.phase).toBe('round-end');
    expect(declared.state.roundResult?.reason).toBe('stop');
    expect(declared.state.roundResult?.entries[0]?.total).toBe(7);
  });

  it('rejects actions outside the current tutorial step', () => {
    expect(getTutorialActionError(1, { kind: 'draw-deck' })).toContain('教学提示');
    expect(getTutorialActionError(2, { kind: 'draw-deck' })).toBeNull();
    expect(getTutorialActionError(2, { kind: 'take-discard', pile: 0 })).toBeNull();
    expect(getTutorialActionError(2, { kind: 'play-duo', cardIds: ['a', 'b'] })).not.toBeNull();
    expect(getTutorialActionError(3, { kind: 'play-duo', cardIds: ['a', 'b'] })).toBeNull();
    expect(getTutorialActionError(5, { kind: 'declare', mode: 'stop' })).toBeNull();
    expect(getTutorialActionError(5, { kind: 'declare', mode: 'last-chance' })).toContain('STOP');
    expect(getTutorialActionError(6, { kind: 'ready', seat: 0 })).not.toBeNull();
  });

  it('builds a three-player steal lesson with a valid shark + swimmer pair', () => {
    const state = buildStealTutorialState();
    expect(state.players).toHaveLength(3);
    expect(state.currentSeat).toBe(0);
    expect(state.phase).toBe('turn-action');
    expect(state.players[1]?.hand.length).toBeGreaterThan(0);
    expect(state.players[2]?.hand.length).toBeGreaterThan(0);
    expect(getLegalActions(state, 0)).toContain('play-duo');

    const shark = state.players[0]?.hand.find((card) => card.type === 'shark');
    const swimmer = state.players[0]?.hand.find((card) => card.type === 'swimmer');
    if (!shark || !swimmer) {
      throw new Error('missing steal pair');
    }
    const result = reduce(state, {
      kind: 'play-duo',
      cardIds: [shark.cardId, swimmer.cardId],
      targetSeat: 1,
    });
    expect(result.error).toBeUndefined();
    expect(result.state.lastEffect?.type).toBe('steal');
    expect(result.state.lastEffect?.seat).toBe(0);
    expect(result.state.players[1]?.hand.length).toBe(2);
    expect(getStealLessonActionError(1, { kind: 'play-duo', cardIds: ['a', 'b'] })).toBeNull();
    expect(getStealLessonActionError(1, { kind: 'end-turn' })).not.toBeNull();
    expect(getStealLessonActionError(2, { kind: 'ready', seat: 0 })).not.toBeNull();
  });
});