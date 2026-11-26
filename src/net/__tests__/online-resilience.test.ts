import { describe, expect, it } from 'vitest';
import { createGame } from '../../core/engine';
import type { GameLogEntry, PublicState } from '../../core/types';
import {
  createGuestSession,
  createHostSession,
} from '../session-adapters';
import {
  createEnvelope,
  isOnlineEnvelope,
  joinOnlineViewChunks,
  makeOnlineViewPayload,
  ONLINE_EVENT_LOG_LIMIT,
  splitOnlineView,
  type OnlineViewPayload,
} from '../online-protocol';
import { toPublicState } from '../protocol';
import type { GameRelay } from '../lan-protocol';

function viewPayload(relay: GameRelay | undefined) {
  if (!relay || relay.kind !== 'view') {
    throw new Error('expected view relay');
  }
  return relay;
}

function logEntry(id: number, round: number): GameLogEntry {
  return {
    id,
    round,
    kind: 'draw-deck',
    seat: 0,
    count: 2,
  };
}

describe('online sync messages', () => {
  it('accepts sync and ack envelopes', () => {
    expect(isOnlineEnvelope(createEnvelope('123456', 'a', 'sync', {}))).toBe(true);
    expect(
      isOnlineEnvelope(
        createEnvelope('123456', 'b', 'ack', {
          kind: 'ack',
          actionId: 'a-1',
          ok: true,
        }),
      ),
    ).toBe(true);
  });
});

describe('online view versioning', () => {
  it('stamps every hosted view with an epoch and an increasing rev', () => {
    const sent: GameRelay[] = [];
    const host = createHostSession({
      names: ['阿福', '小美'],
      sendToSeat: (_seat, data) => sent.push(data),
    });

    const initial = host.getSeatView(1);
    expect(initial?.epoch).toBeTruthy();
    expect(initial?.rev).toBe(1);
    expect(viewPayload(sent[0]).rev).toBe(1);

    host.setConnected(1, false);
    expect(host.getSeatView(1)?.rev).toBe(2);
    expect(viewPayload(sent[sent.length - 1]).rev).toBe(2);
    expect(viewPayload(sent[sent.length - 1]).epoch).toBe(initial?.epoch);
  });

  it('recovers a dropped end-turn view through a seat resync', () => {
    const base = createGame({ names: ['阿福', '小美'], seed: 21 });
    const initialState = { ...base, phase: 'turn-action' as const, currentSeat: 0 };
    const host = createHostSession({
      names: ['阿福', '小美'],
      initialState,
      sendToSeat: () => undefined,
    });
    const startView = host.getSeatView(1);
    if (!startView) {
      throw new Error('missing start view');
    }
    const guest = createGuestSession({
      initialView: startView,
      sendAction: () => undefined,
    });
    expect(guest.getView().publicState.currentSeat).toBe(0);

    // 模拟结束回合的视图在传输中丢失：不把 sent 视图应用到客人。
    expect(host.dispatch({ kind: 'end-turn' }).error).toBeUndefined();
    expect(guest.getView().publicState.currentSeat).toBe(0);

    const fresh = host.getSeatView(1);
    if (!fresh) {
      throw new Error('missing resync view');
    }
    expect(fresh.rev).toBeGreaterThan(startView.rev ?? 0);
    guest.applyView(fresh.publicState, fresh.privateState, {
      rev: fresh.rev,
      epoch: fresh.epoch,
    });
    expect(guest.getView().publicState.currentSeat).toBe(1);
  });

  it('reports rejected remote actions so the guest can resync', () => {
    const host = createHostSession({
      names: ['阿福', '小美'],
      sendToSeat: () => undefined,
    });
    expect(host.receiveAction(0, { kind: 'next-round' }).error).toBeTruthy();
  });

  it('ignores stale or duplicated revisions and accepts a new host epoch', () => {
    const host = createHostSession({
      names: ['阿福', '小美'],
      sendToSeat: () => undefined,
    });
    const base = host.getSeatView(1);
    const baseRev = base?.rev;
    const baseEpoch = base?.epoch;
    if (!base || baseRev === undefined || !baseEpoch) {
      throw new Error('missing view metadata');
    }
    const guest = createGuestSession({
      initialView: base,
      sendAction: () => undefined,
    });

    const sameView = (rev: number, epoch = baseEpoch) =>
      guest.applyView(base.publicState, base.privateState, { rev, epoch });

    expect(sameView(baseRev)).toBe(false);
    expect(sameView(baseRev - 1)).toBe(false);
    expect(sameView(baseRev + 1)).toBe(true);
    expect(sameView(baseRev + 1)).toBe(false);
    expect(sameView(1, String(Number(baseEpoch) + 1))).toBe(true);
    expect(sameView(baseRev + 5, String(Number(baseEpoch) - 1))).toBe(false);
  });

  it('keeps older log entries when the host trims wire payloads', () => {
    const host = createHostSession({
      names: ['阿福', '小美'],
      sendToSeat: () => undefined,
    });
    const base = host.getSeatView(1);
    if (!base) {
      throw new Error('missing seat view');
    }
    const state = host.exportState();
    const guest = createGuestSession({
      initialView: base,
      sendAction: () => undefined,
    });

    const first: PublicState = {
      ...toPublicState({ ...state, eventLog: [logEntry(1, state.round)] }),
    };
    const second: PublicState = {
      ...toPublicState({
        ...state,
        eventLog: [logEntry(2, state.round), logEntry(3, state.round)],
      }),
    };
    guest.applyView(first, base.privateState, { rev: 10, epoch: base.epoch });
    guest.applyView(second, base.privateState, { rev: 11, epoch: base.epoch });
    expect(
      guest.getView().publicState.eventLog.map((entry) => entry.id),
    ).toEqual([1, 2, 3]);

    const nextRound: PublicState = {
      ...toPublicState({
        ...state,
        round: state.round + 1,
        eventLog: [logEntry(1, state.round + 1)],
      }),
    };
    guest.applyView(nextRound, base.privateState, {
      rev: 12,
      epoch: base.epoch,
    });
    expect(
      guest.getView().publicState.eventLog.map((entry) => entry.id),
    ).toEqual([1]);
  });

  it('chunks oversized views below the 5KB transport limit and reassembles them', () => {
    const host = createHostSession({
      names: ['阿福', '小美', '大壮', '玲玲'],
      sendToSeat: () => undefined,
    });
    const state = host.exportState();
    const eventLog: GameLogEntry[] = Array.from({ length: 60 }, (_, index) => ({
      ...logEntry(index + 1, state.round),
      card: {
        cardId: `crab_${index}`,
        type: 'crab',
        color: 'deepBlue',
      },
      pile: (index % 2) as 0 | 1,
      duo: 'shark-swimmer',
      effect: 'steal',
      targetSeat: (index + 1) % 4,
    }));
    const seatView = host.getSeatView(1);
    if (!seatView) {
      throw new Error('missing seat view');
    }
    const payload: OnlineViewPayload = {
      kind: 'view',
      publicState: toPublicState({ ...state, eventLog }),
      privateState: seatView.privateState,
      rev: 9,
      epoch: 'e',
    };
    const chunks = splitOnlineView(payload);
    expect(chunks).not.toBeNull();
    expect(chunks?.length).toBeGreaterThan(1);
    for (const chunk of chunks ?? []) {
      const envelope = JSON.stringify(
        createEnvelope('123456', 'host', 'view-chunk', chunk, 'guest'),
      );
      expect(new TextEncoder().encode(envelope).byteLength).toBeLessThan(5000);
    }
    expect(joinOnlineViewChunks([...(chunks ?? [])].reverse())).toEqual(payload);
  });

  it('caps the event log sent to online guests', () => {
    const host = createHostSession({
      names: ['阿福', '小美'],
      sendToSeat: () => undefined,
    });
    const state = host.exportState();
    const eventLog = Array.from({ length: ONLINE_EVENT_LOG_LIMIT + 10 }, (_, index) =>
      logEntry(index + 1, state.round),
    );
    const publicState = toPublicState({ ...state, eventLog });
    const seatView = host.getSeatView(1);
    if (!seatView) {
      throw new Error('missing seat view');
    }
    const payload = makeOnlineViewPayload(publicState, seatView.privateState, {
      rev: 7,
      epoch: 'e',
    });
    expect(payload.publicState.eventLog).toHaveLength(ONLINE_EVENT_LOG_LIMIT);
    expect(payload.publicState.eventLog[0]?.id).toBe(11);
    expect(payload.rev).toBe(7);
    expect(payload.epoch).toBe('e');
  });
});

describe('online stop settlement chunks', () => {
  it('chunks and reassembles a STOP round-end view for a guest', () => {
    const base = createGame({ names: ['房主', '客人', '第三'], seed: 33 });
    const octopus = [1, 2, 3, 4].map((index) => ({
      cardId: `stop-octopus-${index}`,
      type: 'octopus' as const,
      color: 'purple' as const,
    }));
    const state = {
      ...base,
      phase: 'turn-action' as const,
      currentSeat: 1,
      starterReveal: null,
      players: base.players.map((player) => ({
        ...player,
        hand: player.seat === 1 ? octopus : base.deck.slice(player.seat, player.seat + 5),
        table: base.deck.slice(10 + player.seat, 12 + player.seat),
      })),
    };
    let guest: ReturnType<typeof createGuestSession> | null = null;
    const host = createHostSession({
      names: state.players.map((player) => player.name),
      initialState: state,
      sendToSeat: () => undefined,
    });
    const initial = host.getSeatView(1);
    if (!initial) {
      throw new Error('missing seat view');
    }
    guest = createGuestSession({
      initialView: initial,
      sendAction: (action) => host.receiveAction(1, action),
    });
    guest.dispatch({ kind: 'declare', mode: 'stop' });

    const view = host.getSeatView(1);
    if (!view) {
      throw new Error('missing stop view');
    }
    const payload = makeOnlineViewPayload(view.publicState, view.privateState, {
      rev: view.rev,
      epoch: view.epoch,
    });
    const chunks = splitOnlineView(payload);
    if (chunks) {
      expect(chunks.length).toBeLessThanOrEqual(20);
      const assembled = joinOnlineViewChunks([...chunks].reverse());
      expect(assembled?.publicState.phase).toBe('round-end');
      if (assembled) {
        guest.applyView(assembled.publicState, assembled.privateState, {
          rev: assembled.rev,
          epoch: assembled.epoch,
        });
      }
    } else {
      guest.applyView(payload.publicState, payload.privateState, {
        rev: payload.rev,
        epoch: payload.epoch,
      });
    }
    expect(guest.getView().publicState.phase).toBe('round-end');
    expect(guest.getView().publicState.roundResult?.reason).toBe('stop');
    expect(guest.getView().privateState.legalActions).toEqual(['ready']);
  });
});
