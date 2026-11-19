import type { StorageLike } from './host-snapshot';

export interface PendingLanHost {
  roomId: string;
  hostToken: string;
  hostName: string;
  savedAt: number;
}

export const PENDING_LAN_HOST_KEY = 'ssap.lan.host.pending.v1';
export const PENDING_LAN_HOST_TTL_MS = 2 * 60 * 60 * 1000;

function browserStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch (error) {
    return null;
  }
}

function isPendingHost(value: unknown): value is PendingLanHost {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const pending = value as Partial<PendingLanHost>;
  return (
    typeof pending.roomId === 'string' &&
    pending.roomId.length === 6 &&
    typeof pending.hostToken === 'string' &&
    pending.hostToken.length > 0 &&
    typeof pending.hostName === 'string' &&
    typeof pending.savedAt === 'number'
  );
}

export function savePendingLanHost(
  value: PendingLanHost,
  storage?: StorageLike,
  now = Date.now(),
): void {
  const target = storage ?? browserStorage();
  if (!target) {
    return;
  }
  try {
    target.setItem(PENDING_LAN_HOST_KEY, JSON.stringify({ ...value, savedAt: now }));
  } catch (error) {
    // 存储不可用时忽略，房间仍可正常创建
  }
}

export function readPendingLanHost(
  now = Date.now(),
  storage?: StorageLike,
): PendingLanHost | null {
  const target = storage ?? browserStorage();
  if (!target) {
    return null;
  }
  try {
    const raw = target.getItem(PENDING_LAN_HOST_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isPendingHost(parsed)) {
      return null;
    }
    if (now - parsed.savedAt > PENDING_LAN_HOST_TTL_MS || parsed.savedAt > now + 60_000) {
      return null;
    }
    return parsed;
  } catch (error) {
    return null;
  }
}

export function clearPendingLanHost(storage?: StorageLike): void {
  const target = storage ?? browserStorage();
  if (!target) {
    return;
  }
  try {
    target.removeItem(PENDING_LAN_HOST_KEY);
  } catch (error) {
    // 忽略清理失败
  }
}
