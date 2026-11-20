import { describe, expect, it } from 'vitest';
import {
  ROOM_PASSWORD_MAX_LENGTH,
  channelKeyForAccess,
  hashRoomPassword,
  isRoomAccess,
  isValidRoomPassword,
  roomChannelName,
  sanitizeRoomPassword,
} from '../room-access';

describe('room access', () => {
  it('recognizes the three access modes', () => {
    expect(isRoomAccess('public')).toBe(true);
    expect(isRoomAccess('password')).toBe(true);
    expect(isRoomAccess('private')).toBe(true);
    expect(isRoomAccess('secret')).toBe(false);
    expect(isRoomAccess(undefined)).toBe(false);
  });

  it('keeps passwords numeric and bounded', () => {
    expect(sanitizeRoomPassword(' 12a34-56 ')).toBe('123456');
    expect(sanitizeRoomPassword('1234567')).toHaveLength(ROOM_PASSWORD_MAX_LENGTH);
    expect(isValidRoomPassword('123')).toBe(false);
    expect(isValidRoomPassword('1234')).toBe(true);
    expect(isValidRoomPassword('12a4')).toBe(false);
    expect(isValidRoomPassword('123456')).toBe(true);
  });

  it('derives the same key only for the same room and password', () => {
    const key = hashRoomPassword('482598', '1234');
    expect(key).toBe(hashRoomPassword('482598', '1234'));
    expect(key).not.toBe(hashRoomPassword('482598', '4321'));
    expect(key).not.toBe(hashRoomPassword('482599', '1234'));
    expect(key).not.toContain('1234');
    expect(key).toMatch(/^[a-z0-9]{14}$/);
  });

  it('only derives a channel key for password rooms', () => {
    expect(channelKeyForAccess('482598', 'public', '1234')).toBeUndefined();
    expect(channelKeyForAccess('482598', 'private', '1234')).toBeUndefined();
    expect(channelKeyForAccess('482598', 'password', '1234')).toBe(
      hashRoomPassword('482598', '1234'),
    );
  });

  it('builds a password channel that hides the plaintext password', () => {
    const channel = roomChannelName('482598', hashRoomPassword('482598', '1234'));
    expect(channel.startsWith('seasp-room-482598-')).toBe(true);
    expect(channel).not.toContain('1234');
    expect(roomChannelName('482598')).toBe('seasp-room-482598');
  });
});