import { describe, expect, it } from 'vitest';
import { describeOrderChange } from '../steal-move';

describe('describeOrderChange', () => {
  it('returns null when nothing changed', () => {
    expect(describeOrderChange([0, 1, 2], [0, 1, 2])).toBeNull();
  });

  it('describes an adjacent move as a swap', () => {
    expect(describeOrderChange([0, 1, 2, 3], [0, 2, 1, 3])).toMatchObject({
      label: '02↔03',
      changed: [1, 2],
    });
  });

  it('describes a range move with the moved card and shifted slots', () => {
    const result = describeOrderChange([0, 1, 2, 3, 4, 5], [0, 1, 3, 4, 2, 5]);
    expect(result).not.toBeNull();
    expect(result?.moved).toBe(4);
    expect(result?.changed).toEqual([2, 3, 4]);
    expect(result?.label).toBe('03→05');
  });

  it('handles moves toward the front and ignores length mismatches', () => {
    expect(describeOrderChange([0, 1, 2, 3], [3, 0, 1, 2])?.label).toBe('04→01');
    expect(describeOrderChange([0, 1], [0, 1, 2])).toBeNull();
  });
});
