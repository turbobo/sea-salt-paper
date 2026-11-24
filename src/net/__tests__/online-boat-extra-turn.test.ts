import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import { createGame } from '../../core/engine';
import type { GameState } from '../../core/types';
import type { GameRelay } from '../lan-protocol';
import { createGuestSession, createHostSession } from '../session-adapters';
import type { GuestSession } from '../session-adapters';

let seq = 0;

function card(type: CardType, color: CardColor = 'lightBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_boat_e${seq}`, type, color };
}

function boatState(boats: [CardRef, CardRef]): GameState {
  const base = createGame({ names: ['房主', '客人'], seed: 77 });
  return {
    ...base,
    phase: 'turn-action',
    currentSeat: 1,
    extraTurns: 0,
    starterReveal: null,
    deck: [card('crab'), card('fish'), card('shell')],
    players: base.players.map((player) =>
      player.seat === 1 ? { ...player, hand: [...boats] } : player,
    ),
  };
}

describe('online guest boat extra turn', () => {
  it('allows the guest to draw directly from the queued extra turn', () => {
    const boats: [CardRef, CardRef] = [card('boat'), card('boat')];
    const received: GameRelay[] = [];
    let guest: GuestSession | null = null;
    const actionErrors: Array<string | undefined> = [];
    const host = createHostSession({
      names: ['房主', '客人'],
      initialState: boatState(boats),
      sendToSeat: (_seat, relay) => {
        received.push(relay);
        if (relay.kind === 'view' && guest) {
          guest.applyView(relay.publicState, relay.privateState, {
            rev: relay.rev,
            epoch: relay.epoch,
          });
        }
      },
    });
    const initialView = host.getSeatView(1);
    if (!initialView) {
      throw new Error('missing guest view');
    }
    guest = createGuestSession({
      initialView,
      sendAction: (action) => {
        actionErrors.push(host.receiveAction(1, action).error);
      },
    });

    guest.dispatch({
      kind: 'play-duo',
      cardIds: [boats[0].cardId, boats[1].cardId],
    });
    expect(actionErrors).toEqual([undefined]);
    expect(host.exportState().extraTurns).toBe(1);

    const afterBoat = guest.getView();
    expect(afterBoat.publicState.phase).toBe('turn-action');
    expect(afterBoat.privateState.legalActions).toContain('draw-deck');
    expect(afterBoat.privateState.legalActions).toContain('end-turn');

    guest.dispatch({ kind: 'draw-deck' });
    expect(actionErrors).toEqual([undefined, undefined]);
    const state = host.exportState();
    expect(state.extraTurns).toBe(0);
    expect(state.phase).toBe('turn-choice');
    expect(state.players[1]?.hand).toHaveLength(0);

    const afterDraw = guest.getView();
    expect(afterDraw.publicState.phase).toBe('turn-choice');
    expect(afterDraw.privateState.drawnChoices).toHaveLength(2);
    expect(received.length).toBeGreaterThan(1);
  });
});
