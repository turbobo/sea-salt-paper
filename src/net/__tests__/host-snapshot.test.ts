import { describe, expect, it } from 'vitest';
import { createGame } from '../../core/engine';
import { hashRoomPassword } from '../room-access';
import {
  clearHostSnapshot,
  HOST_SNAPSHOT_KEY,
  HOST_SNAPSHOT_TTL_MS,
  readHostSnapshot,
  saveHostSnapshot,
  type HostSnapshot,
  type StorageLike,
} from '../host-snapshot';

function memoryStorage(): StorageLike {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

function snapshot(kind: HostSnapshot['kind'] = 'online'): HostSnapshot {
  return {
    v: 1,
    kind,
    roomId: '123456',
    hostName: '阿福',
    hostClientId: 'host-1',
    players: [
      { clientId: 'host-1', name: '阿福', seat: 0 },
      { clientId: 'guest-1', name: '小美', seat: 1 },
    ],
    gameState: createGame({ names: ['阿福', '小美'], seed: 7 }),
    savedAt: 0,
  };
}

describe('host snapshot', () => {
  it('saves and restores an online host snapshot', () => {
    const storage = memoryStorage();
    saveHostSnapshot(snapshot(), storage, 1000);
    const restored = readHostSnapshot('online', 2000, storage);
    expect(restored?.roomId).toBe('123456');
    expect(restored?.players).toHaveLength(2);
    expect(restored?.gameState.players).toHaveLength(2);
    expect(restored?.savedAt).toBe(1000);
  });

  it('persists the password room channel key without the plaintext password', () => {
    const storage = memoryStorage();
    const password = '2468';
    const channelKey = hashRoomPassword('123456', password);
    saveHostSnapshot(
      { ...snapshot(), provider: 'leancloud', access: 'password', channelKey },
      storage,
      1000,
    );
    const restored = readHostSnapshot('online', 2000, storage);
    expect(restored?.access).toBe('password');
    expect(restored?.provider).toBe('leancloud');
    expect(restored?.channelKey).toBe(channelKey);
    expect(JSON.stringify(restored)).not.toContain(password);
  });

  it('does not restore a snapshot from another transport', () => {
    const storage = memoryStorage();
    saveHostSnapshot(snapshot('online'), storage, 1000);
    expect(readHostSnapshot('lan', 2000, storage)).toBeNull();
  });

  it('expires snapshots after the TTL', () => {
    const storage = memoryStorage();
    saveHostSnapshot(snapshot(), storage, 1000);
    expect(readHostSnapshot('online', 1000 + HOST_SNAPSHOT_TTL_MS + 1, storage)).toBeNull();
  });

  it('ignores malformed snapshots and clears normally', () => {
    const storage = memoryStorage();
    storage.setItem(HOST_SNAPSHOT_KEY, '{"v":1,"kind":"online"}');
    expect(readHostSnapshot('online', 1000, storage)).toBeNull();
    saveHostSnapshot(snapshot(), storage, 1000);
    clearHostSnapshot(storage);
    expect(storage.getItem(HOST_SNAPSHOT_KEY)).toBeNull();
  });
});
