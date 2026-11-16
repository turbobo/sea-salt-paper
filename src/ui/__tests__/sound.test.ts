import { afterEach, describe, expect, it, vi } from 'vitest';
import { readSoundEnabled, writeSoundEnabled } from '../sound';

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

describe('sound preference', () => {
  it('defaults to off', () => {
    installStorage();
    expect(readSoundEnabled()).toBe(false);
  });

  it('persists the toggle', () => {
    installStorage();
    writeSoundEnabled(true);
    expect(readSoundEnabled()).toBe(true);
    writeSoundEnabled(false);
    expect(readSoundEnabled()).toBe(false);
  });

  it('handles unavailable storage', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(readSoundEnabled()).toBe(false);
    expect(() => writeSoundEnabled(true)).not.toThrow();
  });
});