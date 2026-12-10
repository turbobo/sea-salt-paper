export interface OrderChange {
  moved: number;
  changed: number[];
  label: string;
}

const pad = (value: number) => String(value).padStart(2, '0');

export function describeOrderChange(
  prev: readonly number[],
  next: readonly number[],
): OrderChange | null {
  if (prev.length !== next.length) {
    return null;
  }
  const changed: number[] = [];
  for (let slot = 0; slot < next.length; slot += 1) {
    if (prev[slot] !== next[slot]) {
      changed.push(slot);
    }
  }
  if (changed.length === 0) {
    return null;
  }
  let moved = changed[0] ?? 0;
  let bestDelta = 0;
  next.forEach((value, slot) => {
    const oldSlot = prev.indexOf(value);
    const delta = slot - oldSlot;
    if (Math.abs(delta) > Math.abs(bestDelta)) {
      bestDelta = delta;
      moved = slot;
    }
  });
  const first = changed[0] ?? 0;
  const second = changed[1] ?? 0;
  const isSwap =
    changed.length === 2 &&
    prev[first] === next[second] &&
    prev[second] === next[first];
  const label = isSwap
    ? `${pad(first + 1)}↔${pad(second + 1)}`
    : `${pad(prev.indexOf(next[moved] ?? -1) + 1)}→${pad(moved + 1)}`;
  return { moved, changed, label };
}
