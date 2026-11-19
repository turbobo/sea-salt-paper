import { describe, expect, it } from 'vitest';
import {
  PENDING_LAN_HOST_KEY,
  PENDING_LAN_HOST_TTL_MS,
  clearPendingLanHost,
  readPendingLanHost,
  savePendingLanHost,
} from '../lan-host-pending';
import type { StorageLike } from '../host-snapshot';

function storage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
}

describe('pending LAN host credential', () => {
  it('round-trips a pre-start host token', () => {
    const target = storage();
    savePendingLanHost({ roomId: '666610', hostToken: 'token-1', hostName: '阿福', savedAt: 0 }, target, 1000);
    expect(readPendingLanHost(2000, target)).toEqual({
      roomId: '666610',
      hostToken: 'token-1',
      hostName: '阿福',
      savedAt: 1000,
    });
    clearPendingLanHost(target);
    expect(target.data.has(PENDING_LAN_HOST_KEY)).toBe(false);
  });

  it('drops expired or misdated credentials', () => {
    const target = storage();
    savePendingLanHost({ roomId: '666610', hostToken: 'token-1', hostName: '阿福', savedAt: 0 }, target, 1000);
    expect(readPendingLanHost(1000 + PENDING_LAN_HOST_TTL_MS + 1, target)).toBeNull();
    target.setItem(
      PENDING_LAN_HOST_KEY,
      JSON.stringify({ roomId: '666610', hostToken: 'token-1', hostName: '阿福', savedAt: 100_000 }),
    );
    expect(readPendingLanHost(1000, target)).toBeNull();
  });
});
