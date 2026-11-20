import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  readRoomAccessPreference,
  saveRoomAccessPreference,
} from '../room-access-preference';

function stubStorage(initial?: string) {
  const values = new Map<string, string>();
  if (initial !== undefined) {
    values.set('ssap.roomAccess', initial);
  }
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  return values;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('room access preference', () => {
  it('defaults to public when nothing is stored', () => {
    stubStorage();
    expect(readRoomAccessPreference()).toBe('public');
  });

  it('remembers the last selected access mode', () => {
    const values = stubStorage();
    saveRoomAccessPreference('private');
    expect(values.get('ssap.roomAccess')).toBe('private');
    expect(readRoomAccessPreference()).toBe('private');
  });

  it('ignores invalid stored values', () => {
    stubStorage('invite-only');
    expect(readRoomAccessPreference()).toBe('public');
  });
});