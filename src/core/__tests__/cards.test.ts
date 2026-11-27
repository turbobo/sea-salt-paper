import { describe, expect, it } from 'vitest';
import {
  BASE_CARD_TYPES,
  CARDS,
  CARD_COLORS,
  EXTRA_SALT_CARDS,
  EXTRA_SALT_CARD_TYPES,
  COLOR_META,
  COLOR_QUOTA,
  TYPE_META,
} from '../cards';

describe('card table', () => {
  it('has 58 unique cards', () => {
    expect(CARDS).toHaveLength(58);
    const ids = new Set(CARDS.map((card) => card.cardId));
    expect(ids.size).toBe(58);
  });

  it('matches base type counts', () => {
    for (const type of BASE_CARD_TYPES) {
      const count = CARDS.filter((card) => card.type === type).length;
      expect(count).toBe(TYPE_META[type].total);
    }
  });

  it('adds the Extra Salt cards without changing the base deck', () => {
    expect(EXTRA_SALT_CARDS).toHaveLength(8);
    for (const type of EXTRA_SALT_CARD_TYPES) {
      const count = EXTRA_SALT_CARDS.filter((card) => card.type === type).length;
      expect(count).toBe(TYPE_META[type].total);
    }
  });

  it('matches color quota', () => {
    for (const color of CARD_COLORS) {
      const count = CARDS.filter((card) => card.color === color).length;
      expect(count, color).toBe(COLOR_QUOTA[color]);
    }
  });

  it('makes every mermaid white', () => {
    const mermaids = CARDS.filter((card) => card.type === 'mermaid');
    expect(mermaids).toHaveLength(4);
    for (const card of mermaids) {
      expect(card.color).toBe('white');
    }
  });

  it('uses only known colors', () => {
    for (const card of CARDS) {
      expect(COLOR_META[card.color]).toBeTruthy();
    }
  });
});
