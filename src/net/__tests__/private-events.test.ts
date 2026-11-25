import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import { reduce } from '../../core/engine';
import { toPrivateState, toPublicState } from '../protocol';
import type { GameState, PlayerState } from '../../core/types';

let seq = 0;

function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_pe${seq}`, type, color };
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
    round: 2,
    phase: 'turn-action',
    deck: [],
    discards: [[], []],
    players: [player(0), player(1), player(2)],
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
    privateEvents: [],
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

describe('private steal events', () => {
  it('records the stolen card for actor and victim only', () => {
    const duo = [card('shark'), card('swimmer')];
    const victimCard = card('boat', 'lightBlue');
    const result = reduce(
      makeState({
        players: [player(0, duo), player(1, [victimCard]), player(2, [card('fish')])],
      }),
      {
        kind: 'play-duo',
        cardIds: [duo[0]?.cardId ?? '', duo[1]?.cardId ?? ''],
        targetSeat: 1,
      },
    );

    expect(result.error).toBeUndefined();
    const event = result.state.privateEvents?.[0];
    expect(event).toMatchObject({
      id: 1,
      round: 2,
      actorSeat: 0,
      victimSeat: 1,
      card: victimCard,
    });

    expect(JSON.stringify(toPublicState(result.state))).not.toContain(victimCard.cardId);
    expect(toPrivateState(result.state, 0).privateEvents).toHaveLength(1);
    expect(toPrivateState(result.state, 1).privateEvents).toHaveLength(1);
    expect(toPrivateState(result.state, 2).privateEvents).toHaveLength(0);
    expect(toPrivateState(result.state, 1).privateEvents[0]?.card).toEqual(victimCard);
  });

  it('keeps a bounded history across several steals', () => {
    let state = makeState({
      players: [player(0, []), player(1, []), player(2, [])],
    });
    for (let index = 0; index < 65; index += 1) {
      const duo = [card('shark'), card('swimmer')];
      const victimCard = card('boat', 'lightBlue');
      state = {
        ...state,
        currentSeat: 0,
        phase: 'turn-action',
        players: [
          { ...state.players[0]!, hand: duo },
          { ...state.players[1]!, hand: [victimCard] },
          state.players[2]!,
        ],
      };
      const result = reduce(state, {
        kind: 'play-duo',
        cardIds: [duo[0]?.cardId ?? '', duo[1]?.cardId ?? ''],
        targetSeat: 1,
      });
      expect(result.error).toBeUndefined();
      state = result.state;
    }
    expect(state.privateEvents).toHaveLength(60);
  });
});
