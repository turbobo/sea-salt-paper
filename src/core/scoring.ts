import { CARD_COLORS, type CardColor, type CardType, type CardRef } from './cards';

export interface ScoreBreakdown {
  collection: number;
  pairs: number;
  multipliers: number;
  mermaids: number;
  cardPoints: number;
  colorBonus: number;
  colorCounts: Record<CardColor, number>;
  mermaidColors: CardColor[];
}

const SHELL_POINTS = [0, 0, 2, 4, 6, 8, 10];
const OCTOPUS_POINTS = [0, 0, 3, 6, 9, 12];
const PENGUIN_POINTS = [0, 1, 3, 5];
const SAILOR_POINTS = [0, 0, 5];

function at(table: readonly number[], index: number): number {
  return table[index] ?? 0;
}

export function scoreCards(cards: readonly CardRef[]): ScoreBreakdown {
  const typeCounts: Record<CardType, number> = {
    crab: 0,
    boat: 0,
    fish: 0,
    shark: 0,
    swimmer: 0,
    shell: 0,
    octopus: 0,
    penguin: 0,
    sailor: 0,
    mermaid: 0,
    lighthouse: 0,
    shoal: 0,
    colony: 0,
    captain: 0,
  };
  const colorCounts = Object.fromEntries(
    CARD_COLORS.map((color) => [color, 0]),
  ) as Record<CardColor, number>;

  for (const card of cards) {
    typeCounts[card.type] += 1;
    colorCounts[card.color] += 1;
  }

  const pairs =
    Math.floor(typeCounts.crab / 2) +
    Math.floor(typeCounts.boat / 2) +
    Math.floor(typeCounts.fish / 2) +
    Math.min(typeCounts.shark, typeCounts.swimmer);

  const collection =
    at(SHELL_POINTS, typeCounts.shell) +
    at(OCTOPUS_POINTS, typeCounts.octopus) +
    at(PENGUIN_POINTS, typeCounts.penguin) +
    at(SAILOR_POINTS, typeCounts.sailor);

  const multipliers =
    typeCounts.lighthouse * typeCounts.boat +
    typeCounts.shoal * typeCounts.fish +
    typeCounts.colony * typeCounts.penguin * 2 +
    typeCounts.captain * typeCounts.sailor * 3;

  const sortedColors = [...CARD_COLORS]
    .map((color) => ({ color, count: colorCounts[color] }))
    .filter((item) => item.count > 0)
    .sort((left, right) => right.count - left.count);

  const mermaidColors = sortedColors
    .slice(0, Math.min(typeCounts.mermaid, sortedColors.length))
    .map((item) => item.color);
  const mermaids = sortedColors
    .slice(0, mermaidColors.length)
    .reduce((sum, item) => sum + item.count, 0);

  const colorBonus = sortedColors.reduce(
    (best, item) => Math.max(best, item.count),
    0,
  );

  return {
    collection,
    pairs,
    multipliers,
    mermaids,
    cardPoints: collection + pairs + multipliers + mermaids,
    colorBonus,
    colorCounts,
    mermaidColors,
  };
}
