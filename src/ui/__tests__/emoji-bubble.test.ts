import { describe, expect, it } from 'vitest';
import { shouldFlipEmojiBubble } from '../emoji-bubble';

describe('emoji bubble alignment', () => {
  it('keeps left alignment when the bubble fits', () => {
    expect(shouldFlipEmojiBubble(20, 180, 393)).toBe(false);
  });

  it('flips when the bubble would overflow the right edge', () => {
    expect(shouldFlipEmojiBubble(300, 180, 393)).toBe(true);
  });

  it('respects a custom margin', () => {
    expect(shouldFlipEmojiBubble(190, 180, 393, 16)).toBe(false);
    expect(shouldFlipEmojiBubble(200, 180, 393, 16)).toBe(true);
  });
});
