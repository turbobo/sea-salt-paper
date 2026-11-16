export interface Rng {
  next(): number;
}

export interface RngBox {
  rng: Rng;
  getState(): number;
}

export function createRng(seed: number): RngBox {
  let state = seed >>> 0;
  const rng: Rng = {
    next(): number {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
  return {
    rng,
    getState: () => state,
  };
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rng.next() * (index + 1));
    const current = result[index] as T;
    result[index] = result[swapIndex] as T;
    result[swapIndex] = current;
  }
  return result;
}

export function pickIndex(length: number, rng: Rng): number {
  return Math.floor(rng.next() * length);
}
