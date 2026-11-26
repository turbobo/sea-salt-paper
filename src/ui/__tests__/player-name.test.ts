import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearPlayerName,
  makeGuestName,
  normalizePlayerName,
  readPlayerName,
  savePlayerName,
} from '../player-name';

function installStorage() {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  });
  return values;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('player name memory', () => {
  it('creates a short guest name for invite links', () => {
    const name = makeGuestName();
    expect(name).toMatch(/^游客\d{4}$/);
    expect(normalizePlayerName(name)).toBe(name);
  });

  it('normalizes spaces and truncates to 12 characters', () => {
    expect(normalizePlayerName('  阿   福  ')).toBe('阿 福');
    expect(normalizePlayerName('一二三四五六七八九十甲乙丙')).toHaveLength(12);
    expect(normalizePlayerName('   ')).toBe('');
  });

  it('saves and reads a name from local storage', () => {
    installStorage();
    expect(savePlayerName(' 阿福 ')).toBe('阿福');
    expect(readPlayerName()).toBe('阿福');
  });

  it('clears the stored name', () => {
    const values = installStorage();
    savePlayerName('阿福');
    clearPlayerName();
    expect(values.size).toBe(0);
    expect(readPlayerName()).toBe('');
  });

  it('handles unavailable storage', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    });
    expect(readPlayerName()).toBe('');
    expect(savePlayerName('阿福')).toBe('阿福');
    expect(() => clearPlayerName()).not.toThrow();
  });
});