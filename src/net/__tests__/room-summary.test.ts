import { describe, expect, it } from 'vitest';
import {
  ROOM_LIST_LIMIT,
  isRoomSummary,
  mergeRoomSummaries,
  pruneRoomSummaries,
  sortRoomSummaries,
  type RoomSummary,
} from '../room-summary';

const room = (overrides: Partial<RoomSummary> = {}): RoomSummary => ({
  roomId: '482598',
  hostName: '阿福',
  players: 2,
  capacity: 4,
  started: false,
  joinable: true,
  access: 'public',
  updatedAt: 1000,
  ...overrides,
});

describe('room summaries', () => {
  it('validates room summary shape', () => {
    expect(isRoomSummary(room())).toBe(true);
    expect(isRoomSummary({ ...room(), roomId: '123' })).toBe(false);
    expect(isRoomSummary({ ...room(), players: 5 })).toBe(false);
    expect(isRoomSummary(null)).toBe(false);
  });

  it('puts joinable rooms first and newer rooms first', () => {
    const sorted = sortRoomSummaries([
      room({ roomId: '111111', joinable: false, started: true, updatedAt: 3000 }),
      room({ roomId: '222222', joinable: true, updatedAt: 2000 }),
      room({ roomId: '333333', joinable: true, updatedAt: 4000 }),
    ]);
    expect(sorted.map((item) => item.roomId)).toEqual(['333333', '222222', '111111']);
  });

  it('keeps the newest announcement and expires stale rooms', () => {
    const merged = mergeRoomSummaries(
      [room({ roomId: '111111', updatedAt: 1000 })],
      [
        room({ roomId: '111111', players: 3, updatedAt: 5000 }),
        room({ roomId: '222222', updatedAt: 2000 }),
      ],
      6000,
      30_000,
    );
    expect(merged.find((item) => item.roomId === '111111')?.players).toBe(3);
    expect(merged).toHaveLength(2);
    expect(pruneRoomSummaries(merged, 40_000, 30_000)).toHaveLength(0);
  });

  it('drops stale incoming rooms and keeps access mode', () => {
    const merged = mergeRoomSummaries(
      [],
      [
        room({ roomId: '111111', access: 'password', updatedAt: 19_000 }),
        room({ roomId: '222222', access: 'public', updatedAt: -20_000 }),
      ],
      20_000,
      30_000,
    );
    expect(merged.map((item) => item.roomId)).toEqual(['111111']);
    expect(merged[0]?.access).toBe('password');
    expect(isRoomSummary({ ...room(), access: 'secret' })).toBe(false);
  });

  it('uses local receipt time for TTL but host activity time for ordering', () => {
    const merged = mergeRoomSummaries(
      [],
      [
        room({ roomId: '111111', updatedAt: 1, seenAt: 19_000 }),
        room({ roomId: '222222', updatedAt: 40_000, seenAt: -20_000 }),
      ],
      20_000,
      30_000,
    );
    expect(merged.map((item) => item.roomId)).toEqual(['111111']);
  });

  it('caps the list to the configured limit', () => {
    const rooms = Array.from({ length: ROOM_LIST_LIMIT + 5 }, (_, index) =>
      room({ roomId: String(100000 + index) }),
    );
    expect(mergeRoomSummaries([], rooms, 1000)).toHaveLength(ROOM_LIST_LIMIT);
  });
});
