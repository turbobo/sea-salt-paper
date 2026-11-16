import { describe, expect, it } from 'vitest';
import { isPresenceOnline, PRESENCE_TIMEOUT_MS } from '../presence';

describe('presence timeout', () => {
  it('keeps a player online up to the timeout boundary', () => {
    expect(isPresenceOnline(1000, 1000 + PRESENCE_TIMEOUT_MS)).toBe(true);
  });

  it('marks a player offline after the timeout', () => {
    expect(isPresenceOnline(1000, 1001 + PRESENCE_TIMEOUT_MS)).toBe(false);
  });
});
