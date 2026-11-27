import type { GameState } from '../core/types';
import type { RoomAccess } from './room-access';
import type { OnlineProvider } from './online-transport';

export type HostRoomKind = 'online' | 'lan';

export interface HostSnapshotPlayer {
  clientId: string;
  name: string;
  seat: number;
}

export interface HostSnapshot {
  v: 1;
  kind: HostRoomKind;
  roomId: string;
  hostName: string;
  hostClientId?: string;
  hostToken?: string;
  provider?: OnlineProvider;
  access?: RoomAccess;
  channelKey?: string;
  players: HostSnapshotPlayer[];
  gameState: GameState;
  savedAt: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const HOST_SNAPSHOT_KEY = 'ssap.host.v1';
export const HOST_SNAPSHOT_TTL_MS = 2 * 60 * 60 * 1000;

function browserStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch (error) {
    return null;
  }
}

function isPlayer(value: unknown): value is HostSnapshotPlayer {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const player = value as Partial<HostSnapshotPlayer>;
  return (
    typeof player.clientId === 'string' &&
    typeof player.name === 'string' &&
    typeof player.seat === 'number'
  );
}

function isSnapshot(value: unknown): value is HostSnapshot {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const snapshot = value as Partial<HostSnapshot>;
  return (
    snapshot.v === 1 &&
    (snapshot.kind === 'online' || snapshot.kind === 'lan') &&
    typeof snapshot.roomId === 'string' &&
    typeof snapshot.hostName === 'string' &&
    Array.isArray(snapshot.players) &&
    snapshot.players.every(isPlayer) &&
    (snapshot.provider === undefined ||
      snapshot.provider === 'goeasy' ||
      snapshot.provider === 'leancloud') &&
    (snapshot.access === undefined ||
      snapshot.access === 'public' ||
      snapshot.access === 'password' ||
      snapshot.access === 'private') &&
    (snapshot.channelKey === undefined || typeof snapshot.channelKey === 'string') &&
    typeof snapshot.gameState === 'object' &&
    snapshot.gameState !== null &&
    typeof snapshot.savedAt === 'number'
  );
}

export function saveHostSnapshot(
  snapshot: HostSnapshot,
  storage?: StorageLike,
  now = Date.now(),
): void {
  const target = storage ?? browserStorage();
  if (!target) {
    return;
  }
  try {
    target.setItem(
      HOST_SNAPSHOT_KEY,
      JSON.stringify({ ...snapshot, v: 1, savedAt: now }),
    );
  } catch (error) {
    // 存储不可用时忽略，游戏本身不受影响
  }
}

export function readHostSnapshot(
  kind: HostRoomKind,
  now = Date.now(),
  storage?: StorageLike,
): HostSnapshot | null {
  const target = storage ?? browserStorage();
  if (!target) {
    return null;
  }
  try {
    const raw = target.getItem(HOST_SNAPSHOT_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isSnapshot(parsed) || parsed.kind !== kind) {
      return null;
    }
    if (now - parsed.savedAt > HOST_SNAPSHOT_TTL_MS || parsed.savedAt > now + 60_000) {
      return null;
    }
    return parsed;
  } catch (error) {
    return null;
  }
}

export function clearHostSnapshot(storage?: StorageLike): void {
  const target = storage ?? browserStorage();
  if (!target) {
    return;
  }
  try {
    target.removeItem(HOST_SNAPSHOT_KEY);
  } catch (error) {
    // 忽略清理失败
  }
}

export function isPageReload(): boolean {
  try {
    const navigation = performance.getEntriesByType('navigation')[0] as
      | PerformanceNavigationTiming
      | undefined;
    return navigation?.type === 'reload';
  } catch (error) {
    return false;
  }
}
