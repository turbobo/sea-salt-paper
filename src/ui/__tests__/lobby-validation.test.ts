import { describe, expect, it } from 'vitest';
import { canCreateRoom, canJoinRoom, ROOM_CODE_LENGTH } from '../lobby-validation';

describe('lobby validation', () => {
  it('requires a non-blank nickname to create a room', () => {
    expect(canCreateRoom('')).toBe(false);
    expect(canCreateRoom('   ')).toBe(false);
    expect(canCreateRoom('阿福')).toBe(true);
  });

  it('requires nickname and a six-digit room code to join', () => {
    expect(canJoinRoom('阿福', '')).toBe(false);
    expect(canJoinRoom('阿福', '12345')).toBe(false);
    expect(canJoinRoom('阿福', '123456')).toBe(true);
    expect(canJoinRoom('', '123456')).toBe(false);
    expect(ROOM_CODE_LENGTH).toBe(6);
  });
});
