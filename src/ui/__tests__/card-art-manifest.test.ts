import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BASE_CARD_TYPES } from '../../core/cards';

const root = resolve(process.cwd(), 'public', 'cards', 'v2');
const manifest = JSON.parse(readFileSync(resolve(root, 'manifest.json'), 'utf8')) as {
  sizes: Record<string, number>;
  types: Record<string, Record<string, string>>;
  precache: string[];
};

describe('card art manifest', () => {
  it('covers every base card type with all three WebP tiers', () => {
    // 扩展卡暂未出正式卡图，运行时回退 SVG；manifest 只需覆盖基础 14 类。
    expect(Object.keys(manifest.types).sort()).toEqual([...BASE_CARD_TYPES].sort());
    for (const type of BASE_CARD_TYPES) {
      for (const tier of ['mini', 'sm', 'lg']) {
        const relative = manifest.types[type]?.[tier];
        expect(relative, `${type}/${tier}`).toBeTruthy();
        expect(existsSync(resolve(root, tier, `${type}.webp`))).toBe(true);
      }
    }
  });

  it('precaches exactly the base mini and sm tiers', () => {
    expect(manifest.precache).toHaveLength(BASE_CARD_TYPES.length * 2);
    expect(manifest.sizes.mini).toBe(64);
    expect(manifest.sizes.sm).toBe(256);
    expect(manifest.sizes.lg).toBe(512);
  });
});
