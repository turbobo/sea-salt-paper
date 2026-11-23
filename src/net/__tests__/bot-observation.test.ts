import { describe, expect, it } from 'vitest';
import { CARDS } from '../../core/cards';
import { createGame } from '../../core/engine';
import { buildBotObservation } from '../bot-observation';

describe('bot observation privacy', () => {
  it('does not expose the deck order or other players hidden hands', () => {
    const state = createGame({
      names: ['你', '阿福', '小美'],
      seed: 7,
      starterSeat: 0,
    });
    const observation = buildBotObservation(state, 0);

    expect(observation).not.toHaveProperty('deck');
    expect(observation.players[1]).not.toHaveProperty('hand');
    expect(observation.players[2]).not.toHaveProperty('hand');
    expect(observation.legalActions).toEqual(['confirm-starter']);
  });

  it('stays identical when only hidden information changes', () => {
    const state = createGame({
      names: ['你', '阿福', '小美'],
      seed: 11,
      starterSeat: 1,
    });
    state.players[1]!.hand = CARDS.slice(0, 2).map((card) => ({ ...card }));
    state.players[2]!.hand = CARDS.slice(2, 4).map((card) => ({ ...card }));
    const base = buildBotObservation(state, 0);

    const changed = JSON.parse(JSON.stringify(state)) as typeof state;
    changed.deck.reverse();
    changed.players[1]!.hand = CARDS.slice(4, 6).map((card) => ({ ...card }));
    changed.players[2]!.hand = CARDS.slice(6, 8).map((card) => ({ ...card }));

    expect(buildBotObservation(changed, 0)).toEqual(base);
  });
});
