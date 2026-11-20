import { isRoomAccess, type RoomAccess } from './room-access';

export interface RoomSummary {
  roomId: string;
  hostName: string;
  players: number;
  capacity: number;
  started: boolean;
  joinable: boolean;
  access: RoomAccess;
  updatedAt: number;
  seenAt?: number;
}

export const ROOM_LIST_TTL_MS = 30_000;
export const ROOM_LIST_LIMIT = 20;

export function isRoomSummary(value: unknown): value is RoomSummary {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const room = value as Partial<RoomSummary>;
  return (
    typeof room.roomId === 'string' &&
    room.roomId.length === 6 &&
    typeof room.hostName === 'string' &&
    room.hostName.length > 0 &&
    Number.isInteger(room.players) &&
    Number.isInteger(room.capacity) &&
    (room.players as number) >= 0 &&
    (room.players as number) <= (room.capacity as number) &&
    typeof room.started === 'boolean' &&
    typeof room.joinable === 'boolean' &&
    isRoomAccess(room.access) &&
    typeof room.updatedAt === 'number' &&
    (room.seenAt === undefined || typeof room.seenAt === 'number')
  );
}

export function sortRoomSummaries(rooms: readonly RoomSummary[]): RoomSummary[] {
  return [...rooms].sort((left, right) => {
    if (left.joinable !== right.joinable) {
      return left.joinable ? -1 : 1;
    }
    return right.updatedAt - left.updatedAt;
  });
}

export function mergeRoomSummaries(
  previous: readonly RoomSummary[],
  incoming: readonly RoomSummary[],
  now = Date.now(),
  ttl = ROOM_LIST_TTL_MS,
): RoomSummary[] {
  const next = new Map<string, RoomSummary>();
  for (const room of previous) {
    if (isRoomSummary(room) && now - (room.seenAt ?? room.updatedAt) <= ttl) {
      next.set(room.roomId, room);
    }
  }
  for (const room of incoming) {
    if (!isRoomSummary(room) || now - (room.seenAt ?? room.updatedAt) > ttl) {
      continue;
    }
    const current = next.get(room.roomId);
    if (!current || room.updatedAt >= current.updatedAt) {
      next.set(room.roomId, room);
    }
  }
  return sortRoomSummaries([...next.values()].slice(0, ROOM_LIST_LIMIT));
}

export function pruneRoomSummaries(
  rooms: readonly RoomSummary[],
  now = Date.now(),
  ttl = ROOM_LIST_TTL_MS,
): RoomSummary[] {
  return sortRoomSummaries(
    rooms.filter((room) => now - (room.seenAt ?? room.updatedAt) <= ttl),
  );
}
