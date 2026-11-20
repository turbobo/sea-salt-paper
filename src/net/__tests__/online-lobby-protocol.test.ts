import { describe, expect, it } from 'vitest';
import { isOnlineLobbyMessage } from '../online-protocol';

describe('online lobby directory protocol', () => {
  it('accepts room announcements and closed messages', () => {
    expect(
      isOnlineLobbyMessage({
        kind: 'room',
        roomId: '482598',
        hostName: '阿福',
        players: 2,
        capacity: 4,
        started: false,
        access: 'public',
        ts: 1000,
      }),
    ).toBe(true);
    expect(isOnlineLobbyMessage({ kind: 'closed', roomId: '482598', ts: 1000 })).toBe(true);
  });

  it('accepts legacy announcements without access and rejects unknown access', () => {
    const base = {
      kind: 'room' as const,
      roomId: '482598',
      hostName: '阿福',
      players: 2,
      capacity: 4,
      started: false,
      ts: 1000,
    };
    expect(isOnlineLobbyMessage(base)).toBe(true);
    expect(isOnlineLobbyMessage({ ...base, access: 'password' })).toBe(true);
    expect(isOnlineLobbyMessage({ ...base, access: 'invite-only' })).toBe(false);
  });

  it('rejects malformed announcements', () => {
    expect(isOnlineLobbyMessage({ kind: 'room', roomId: '123', hostName: '阿福', players: 1, capacity: 4, started: false, ts: 1 })).toBe(false);
    expect(isOnlineLobbyMessage({ kind: 'room', roomId: '482598', hostName: '', players: 1, capacity: 4, started: false, ts: 1 })).toBe(false);
    expect(isOnlineLobbyMessage({ kind: 'room', roomId: '482598', hostName: '阿福', players: 5, capacity: 4, started: false, ts: 1 })).toBe(false);
    expect(isOnlineLobbyMessage(null)).toBe(false);
  });
});
