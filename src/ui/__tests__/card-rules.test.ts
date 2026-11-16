import { describe, expect, it } from 'vitest';
import { CARD_TYPES } from '../../core/cards';
import { CARD_RULES } from '../card-rules';

describe('card rules', () => {
  it('covers all card types with a category and two-line rule', () => {
    for (const type of CARD_TYPES) {
      const rule = CARD_RULES[type];
      expect(rule.tag.length).toBe(1);
      expect(rule.band).toHaveLength(2);
      expect(rule.band[0].length).toBeGreaterThan(0);
      expect(rule.band[1].length).toBeGreaterThan(0);
    }
  });

  it('uses the intended category tones', () => {
    expect(CARD_RULES.boat.tone).toBe('seal');
    expect(CARD_RULES.shell.tone).toBe('gold');
    expect(CARD_RULES.captain.tone).toBe('sea');
    expect(CARD_RULES.mermaid.tone).toBe('pink');
  });
});