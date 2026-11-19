import { describe, expect, it } from 'vitest';
import type { CardRef } from '../cards';
import { createGame, getDuoKind, getLegalActions, reduce } from '../engine';
import { createRng } from '../rng';
import type { Action, GameState } from '../types';

function findDuo(hand: CardRef[]): [CardRef, CardRef] | null {
  for (let first = 0; first < hand.length; first += 1) {
    for (let second = first + 1; second < hand.length; second += 1) {
      const left = hand[first];
      const right = hand[second];
      if (left && right && getDuoKind([left, right])) {
        return [left, right];
      }
    }
  }
  return null;
}

function pick<T>(items: readonly T[], next: () => number): T | undefined {
  if (items.length === 0) {
    return undefined;
  }
  return items[Math.floor(next() * items.length)];
}

function chooseAction(state: GameState, next: () => number): Action {
  switch (state.phase) {
    case 'turn-draw': {
      const legal = getLegalActions(state, state.currentSeat);
      if (legal.includes('confirm-starter')) {
        return { kind: 'confirm-starter' };
      }
      if (legal.includes('draw-deck') && next() < 0.7) {
        return { kind: 'draw-deck' };
      }
      const piles: Array<0 | 1> = [];
      if (state.discards[0].length > 0) piles.push(0);
      if (state.discards[1].length > 0) piles.push(1);
      const pile = pick(piles, next);
      if (pile !== undefined && legal.includes('take-discard')) {
        return { kind: 'take-discard', pile };
      }
      if (legal.includes('end-turn')) {
        return { kind: 'end-turn' };
      }
      return { kind: 'draw-deck' };
    }
    case 'turn-choice': {
      const choice = pick(state.drawnChoices ?? [], next);
      if (!choice) {
        return { kind: 'end-turn' };
      }
      return { kind: 'choose-keep', cardId: choice.cardId, pile: next() < 0.5 ? 0 : 1 };
    }
    case 'turn-action': {
      const player = state.players[state.currentSeat];
      const legal = getLegalActions(state, state.currentSeat);
      const duo = player ? findDuo(player.hand) : null;
      const roll = next();
      if (legal.includes('declare') && roll < 0.3) {
        return { kind: 'declare', mode: next() < 0.5 ? 'stop' : 'last-chance' };
      }
      if (duo && roll < 0.78) {
        return { kind: 'play-duo', cardIds: [duo[0].cardId, duo[1].cardId] };
      }
      return { kind: 'end-turn' };
    }
    case 'pending-crab': {
      const crab = state.pendingCrab;
      if (!crab) {
        return { kind: 'end-turn' };
      }
      if (crab.pileIndex === null) {
        return { kind: 'crab-open', pile: next() < 0.5 ? 0 : 1 };
      }
      const card = pick(state.discards[crab.pileIndex], next);
      if (!card) {
        return { kind: 'end-turn' };
      }
      return { kind: 'crab-pick', cardId: card.cardId };
    }
    case 'round-end': {
      const ready = state.readySeats ?? [];
      const waiting = state.players.find((player) => !ready.includes(player.seat));
      return waiting
        ? { kind: 'ready', seat: waiting.seat }
        : { kind: 'next-round' };
    }
    default:
      return { kind: 'end-turn' };
  }
}

function totalCards(state: GameState): number {
  return (
    state.deck.length +
    state.discards[0].length +
    state.discards[1].length +
    state.players.reduce(
      (sum, player) => sum + player.hand.length + player.table.length,
      0,
    ) +
    (state.drawnChoices?.length ?? 0)
  );
}

describe('engine invariants', () => {
  it('keeps 58 cards and reaches game over across random games', () => {
    for (let index = 0; index < 20; index += 1) {
      const seed = 1000 + index;
      const box = createRng(seed);
      const next = () => box.rng.next();
      let state = createGame({
        names: ['A', 'B', 'C'],
        seed,
        starterSeat: seed % 3,
      });
      let steps = 0;

      while (state.phase !== 'game-over' && steps < 4000) {
        const action = chooseAction(state, next);
        const result = reduce(state, action);
        expect(result.error, `seed ${seed} step ${steps} (${action.kind})`).toBeUndefined();
        state = result.state;
        expect(totalCards(state), `seed ${seed} step ${steps}`).toBe(58);
        steps += 1;
      }

      expect(state.phase, `seed ${seed} did not finish`).toBe('game-over');
    }
  });

  it('rejects illegal actions without mutating the state', () => {
    const state = createGame({ names: ['A', 'B'], seed: 7 });
    const result = reduce(state, { kind: 'declare', mode: 'stop' });
    expect(result.error).toBeTruthy();
    expect(result.state).toBe(state);
  });

  it('returns an error instead of throwing for malformed actions', () => {
    const state = createGame({ names: ['A', 'B'], seed: 8 });
    expect(() =>
      reduce(state, { kind: 'take-discard', pile: 9 } as never),
    ).not.toThrow();
    const result = reduce(state, { kind: 'take-discard', pile: 9 } as never);
    expect(result.error).toBe('invalid action');
    expect(result.state).toBe(state);
  });
});
