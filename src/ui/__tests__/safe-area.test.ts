import { describe, expect, it } from 'vitest';
import { hasSafeArea } from '../safe-area';

describe('safe area', () => {
  it('treats any inset above zero as safe area present', () => {
    expect(hasSafeArea({ top: 47, right: 0, bottom: 34, left: 0 })).toBe(true);
    expect(hasSafeArea({ top: 0, right: 44, bottom: 0, left: 44 })).toBe(true);
    expect(hasSafeArea({ top: 0, right: 0, bottom: 0, left: 0 })).toBe(false);
  });
});
