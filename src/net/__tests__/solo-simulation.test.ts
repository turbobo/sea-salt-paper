import { describe, expect, it } from 'vitest';
import { createGame, reduce } from '../../core/engine';
import { createRng } from '../../core/rng';
import type { BotLevel } from '../../bot/types';
import { chooseBotAction } from '../../bot/policy';
import { buildBotObservation } from '../bot-observation';

function playBotGame(playerCount: number, seed: number, level: BotLevel): number {
  const names = Array.from({ length: playerCount }, (_, index) => `P${index}`);
  let state = createGame({ names, seed, starterSeat: 0 });
  const random = createRng(seed ^ 0x51f15e).rng.next;
  let steps = 0;

  while (state.phase !== 'game-over' && steps < 8_000) {
    steps += 1;
    if (state.phase === 'round-end') {
      for (const player of state.players) {
        const ready = reduce(state, { kind: 'ready', seat: player.seat });
        expect(ready.error).toBeUndefined();
        state = ready.state;
      }
      const next = reduce(state, { kind: 'next-round', force: true });
      expect(next.error).toBeUndefined();
      state = next.state;
      continue;
    }

    const seat = state.currentSeat;
    const observation = buildBotObservation(state, seat);
    const action = chooseBotAction(observation, level, random);
    expect(action).toBeTruthy();
    if (!action) {
      return steps;
    }
    const result = reduce(state, action);
    expect(result.error).toBeUndefined();
    state = result.state;
  }

  expect(state.phase).toBe('game-over');
  return steps;
}

describe('bot-only simulation', () => {
  it('finishes 2-4 player games on all levels without illegal actions or dead loops', () => {
    const levels: BotLevel[] = ['easy', 'normal', 'hard'];
    for (const level of levels) {
      for (let seed = 1; seed <= 20; seed += 1) {
        const playerCount = 2 + (seed % 3);
        playBotGame(playerCount, seed, level);
      }
    }
  });
});
