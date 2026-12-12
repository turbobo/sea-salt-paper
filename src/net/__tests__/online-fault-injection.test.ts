import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../../core/engine';
import type { GameState } from '../../core/types';
import { getAutoAction, getAutoPilotSeat } from '../auto-pilot';
import type { GameRelay } from '../lan-protocol';
import {
  createEnvelope,
  joinOnlineViewChunks,
  makeOnlineViewPayload,
  splitOnlineView,
  type OnlineViewPayload,
} from '../online-protocol';
import { createGuestSession, createHostSession } from '../session-adapters';
import { shrinkTencentViewEnvelope } from '../tencent-client';

function relayView(relay: GameRelay | undefined): OnlineViewPayload {
  if (!relay || relay.kind !== 'view') {
    throw new Error('expected view relay');
  }
  return makeOnlineViewPayload(relay.publicState, relay.privateState, {
    rev: relay.rev,
    epoch: relay.epoch,
    turnId: relay.turnId,
  });
}

function applyView(
  guest: ReturnType<typeof createGuestSession>,
  payload: OnlineViewPayload,
  mode: 'update' | 'snapshot',
) {
  return guest.applyView(payload.publicState, payload.privateState, {
    rev: payload.rev,
    epoch: payload.epoch,
    turnId: payload.turnId,
    mode,
  });
}

describe('online fault injection', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('stamps a new turn id for accepted actions but not for emoji', () => {
    const base = createGame({ names: ['A', 'B'], seed: 42 });
    const host = createHostSession({
      names: ['A', 'B'],
      sendToSeat: () => {},
      initialState: base,
    });
    const initialTurnId = host.getView().turnId;
    expect(initialTurnId).toBe(1);

    const seat = getAutoPilotSeat(host.exportState());
    const action = getAutoAction(host.exportState());
    expect(action).not.toBeNull();
    const result = host.receiveAction(seat, action as NonNullable<typeof action>);
    expect(result.error).toBeUndefined();
    expect(host.getView().turnId).toBe((initialTurnId ?? 0) + 1);

    const beforeEmoji = host.getView().turnId;
    host.receiveAction(seat === 0 ? 1 : 0, { kind: 'send-emoji', emoji: '😀' });
    expect(host.getView().turnId).toBe(beforeEmoji);
    host.dispose();
  });

  it('applies a forced snapshot at the same rev but rejects a normal duplicate', () => {
    const sent: GameRelay[] = [];
    const host = createHostSession({
      names: ['A', 'B'],
      sendToSeat: (_seat, data) => sent.push(data),
    });
    const initial = host.getSeatView(1);
    expect(initial).not.toBeNull();
    const guest = createGuestSession({
      initialView: initial as NonNullable<typeof initial>,
      sendAction: () => {},
    });

    host.setConnected(1, false);
    const lostView = relayView(sent[sent.length - 1]);
    expect(applyView(guest, lostView, 'update')).toBe(true);
    expect(guest.getView().rev).toBe(lostView.rev);
    expect(guest.getView().turnId).toBe(lostView.turnId);

    expect(applyView(guest, lostView, 'update')).toBe(false);
    expect(applyView(guest, lostView, 'snapshot')).toBe(true);
    expect(guest.getView().rev).toBe(lostView.rev);
    expect(guest.getView().turnId).toBe(lostView.turnId);
    host.dispose();
  });

  it('recovers a dropped view through a snapshot with the latest rev and turn id', () => {
    const sent: GameRelay[] = [];
    const host = createHostSession({
      names: ['A', 'B'],
      sendToSeat: (_seat, data) => sent.push(data),
    });
    const initial = host.getSeatView(1);
    const guest = createGuestSession({
      initialView: initial as NonNullable<typeof initial>,
      sendAction: () => {},
    });
    const startRev = guest.getView().rev ?? 0;

    // 模拟连续两次视图丢失，再通过快照恢复。
    host.setConnected(1, false);
    host.setConnected(1, true);
    expect(sent.length).toBeGreaterThan(0);
    const current = host.getSeatView(1);
    expect(current).not.toBeNull();
    const snapshot = relayView({
      kind: 'view',
      publicState: (current as NonNullable<typeof current>).publicState,
      privateState: (current as NonNullable<typeof current>).privateState,
      rev: (current as NonNullable<typeof current>).rev,
      epoch: (current as NonNullable<typeof current>).epoch,
      turnId: (current as NonNullable<typeof current>).turnId,
    });
    expect(snapshot.rev).toBeGreaterThan(startRev);
    expect(applyView(guest, snapshot, 'snapshot')).toBe(true);
    expect(guest.getView().rev).toBe(snapshot.rev);
    expect(guest.getView().turnId).toBe(snapshot.turnId);
    host.dispose();
  });

  it('auto-plays a connected seat after the turn timeout', () => {
    vi.useFakeTimers();
    const base = createGame({ names: ['A', 'B'], seed: 42 });
    const seat = getAutoPilotSeat(base);
    const initialTurnId = 1;
    const host = createHostSession({
      names: ['A', 'B'],
      sendToSeat: () => {},
      initialState: base,
      turnTimeoutMs: 5_000,
    });
    expect(host.getView().turnId).toBe(initialTurnId);
    expect(host.exportState().autoPlay).toBeNull();

    vi.advanceTimersByTime(4_999);
    expect(host.getView().turnId).toBe(initialTurnId);
    expect(host.exportState().autoPlay).toBeNull();

    vi.advanceTimersByTime(1);
    vi.advanceTimersByTime(5_000);
    const state = host.exportState();
    expect(state.autoPlay).not.toBeNull();
    expect(host.getView().turnId).toBeGreaterThan(initialTurnId);
    expect(
      state.eventLog.some((entry) => entry.kind === 'auto-play' && entry.seat === seat),
    ).toBe(true);
    host.dispose();
  });

  it('keeps turn id and snapshot mode when a view is split into chunks', () => {
    const host = createHostSession({
      names: ['A', 'B'],
      sendToSeat: () => {},
    });
    const view = host.getSeatView(0);
    expect(view).not.toBeNull();
    const payload = makeOnlineViewPayload(
      (view as NonNullable<typeof view>).publicState,
      (view as NonNullable<typeof view>).privateState,
      {
        rev: (view as NonNullable<typeof view>).rev,
        epoch: (view as NonNullable<typeof view>).epoch,
        turnId: (view as NonNullable<typeof view>).turnId,
        mode: 'snapshot',
      },
    );
    payload.publicState = {
      ...payload.publicState,
      eventLog: Array.from({ length: 120 }, (_, index) => ({
        id: index + 1,
        round: 1,
        kind: 'draw-deck' as const,
        seat: 0,
        count: 2,
        note: 'x'.repeat(80),
      })) as unknown as typeof payload.publicState.eventLog,
    };
    const chunks = splitOnlineView(payload);
    expect(chunks).not.toBeNull();
    const joined = joinOnlineViewChunks(chunks ?? []);
    expect(joined).not.toBeNull();
    expect(joined?.turnId).toBe(payload.turnId);
    expect(joined?.mode).toBe('snapshot');
    host.dispose();
  });

  it('shrinks an oversized tencent view while preserving turn id', () => {
    const host = createHostSession({
      names: ['A', 'B'],
      sendToSeat: () => {},
    });
    const view = host.getSeatView(0);
    expect(view).not.toBeNull();
    const payload = makeOnlineViewPayload(
      (view as NonNullable<typeof view>).publicState,
      (view as NonNullable<typeof view>).privateState,
      {
        rev: (view as NonNullable<typeof view>).rev,
        epoch: (view as NonNullable<typeof view>).epoch,
        turnId: (view as NonNullable<typeof view>).turnId,
        mode: 'snapshot',
      },
    );
    payload.publicState = {
      ...payload.publicState,
      eventLog: Array.from({ length: 80 }, (_, index) => ({
        id: index + 1,
        round: 1,
        kind: 'draw-deck' as const,
        seat: 0,
        count: 2,
        note: 'x'.repeat(160),
      })) as unknown as typeof payload.publicState.eventLog,
    };
    const envelope = createEnvelope('123456', 'host', 'view', payload, 'guest');
    const shrunk = shrinkTencentViewEnvelope(envelope, 6_000);
    expect(shrunk).not.toBeNull();
    expect(shrunk?.bytes).toBeLessThanOrEqual(6_000);
    const shrunkPayload = shrunk?.envelope.payload as OnlineViewPayload;
    expect(shrunkPayload.turnId).toBe(payload.turnId);
    expect(shrunkPayload.mode).toBe('snapshot');
    expect(shrunkPayload.publicState.eventLog.length).toBeLessThan(
      payload.publicState.eventLog.length,
    );
    host.dispose();
  });

  it('advances the game through repeated timeout cycles without a dead turn', () => {
    vi.useFakeTimers();
    const base = createGame({ names: ['A', 'B'], seed: 7 });
    const host = createHostSession({
      names: ['A', 'B'],
      sendToSeat: () => {},
      initialState: base,
      turnTimeoutMs: 3_000,
    });
    const start = host.exportState();
    const startTurnId = host.getView().turnId ?? 0;
    for (let index = 0; index < 6; index += 1) {
      vi.advanceTimersByTime(6_000);
    }
    const state = host.exportState();
    const signatures = new Set(
      [start, state].map(
        (value: GameState) =>
          `${value.round}:${value.currentSeat}:${value.phase}:${value.eventLog.length}`,
      ),
    );
    expect(signatures.size).toBeGreaterThan(1);
    expect(host.getView().turnId).toBeGreaterThan(startTurnId);
    host.dispose();
  });
});
