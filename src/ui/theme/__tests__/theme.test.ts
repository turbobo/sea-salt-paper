import { describe, expect, it } from 'vitest';
import { CARD_COLORS, CARD_TYPES, COLOR_META, TYPE_META } from '../../../core/cards';
import { CARD_BADGES, CARD_EN_NAMES, CARD_NAMES, COLOR_NAMES } from '../../i18n/strings.zh';
import { SKINS, isSkinId, isThemeMode, resolveSkin } from '../themes';

describe('resolveSkin', () => {
  it('follows system preference in system mode', () => {
    expect(resolveSkin('system', false)).toBe('paper');
    expect(resolveSkin('system', true)).toBe('deep');
  });

  it('keeps explicit modes regardless of system preference', () => {
    expect(resolveSkin('paper', true)).toBe('paper');
    expect(resolveSkin('deep', false)).toBe('deep');
  });
});

describe('theme mode guards', () => {
  it('accepts only known modes and skins', () => {
    expect(isThemeMode('system')).toBe(true);
    expect(isThemeMode('paper')).toBe(true);
    expect(isThemeMode('deep')).toBe(true);
    expect(isThemeMode('dark')).toBe(false);
    expect(isThemeMode(null)).toBe(false);

    expect(isSkinId('paper')).toBe(true);
    expect(isSkinId('deep')).toBe(true);
    expect(isSkinId('system')).toBe(false);
  });

  it('registers both skins with metadata', () => {
    expect(Object.keys(SKINS)).toEqual(['paper', 'deep']);
    expect(SKINS.paper.label).toBeTruthy();
    expect(SKINS.deep.description).toBeTruthy();
  });
});

describe('card registry', () => {
  it('has 19 types and 66 cards in total', () => {
    expect(CARD_TYPES).toHaveLength(19);
    const total = CARD_TYPES.reduce((sum, type) => sum + TYPE_META[type].total, 0);
    expect(total).toBe(66);
  });

  it('has 11 colors with valid glyph and ink', () => {
    expect(CARD_COLORS).toHaveLength(11);
    for (const color of CARD_COLORS) {
      const meta = COLOR_META[color];
      expect(meta.id).toBe(color);
      expect(meta.glyph).toBeTruthy();
      expect(meta.ink === '#FFFFFF' || meta.ink === '#1E2A32').toBe(true);
    }
  });

  it('has complete copy for every type and color', () => {
    for (const type of CARD_TYPES) {
      expect(CARD_NAMES[type]).toBeTruthy();
      expect(CARD_EN_NAMES[type]).toBeTruthy();
      expect(CARD_BADGES[type]).toBeTruthy();
    }
    for (const color of CARD_COLORS) {
      expect(COLOR_NAMES[color]).toBeTruthy();
    }
  });
});
