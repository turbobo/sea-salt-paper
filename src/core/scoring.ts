import { CARD_COLORS, type CardColor, type CardType, type CardRef } from './cards';

export interface ScoreBreakdown {
  collection: number;
  pairs: number;
  multipliers: number;
  mermaids: number;
  starfish: number;
  cardPoints: number;
  colorBonus: number;
  colorCounts: Record<CardColor, number>;
  mermaidColors: CardColor[];
}

export interface ScoreOptions {
  /** 海马可作为一张现有收集卡参与计分。 */
  seahorse?: boolean;
  /** Extra Pepper: Dance of the Shells，每张贝壳 2 分。 */
  shellDouble?: boolean;
  /** Extra Pepper: Kraken，每张章鱼 1 分。 */
  octopusOne?: boolean;
  /** Extra Pepper: Tornado，美人鱼不计分但仍可 4 张获胜。 */
  mermaidsScore?: boolean;
  /** Extra Salt: 每完成一组海星三人组额外 +2。 */
  starfishTrioBonus?: number;
  /** Extra Pepper: Water Rodeo，同型鲨鱼/游泳者也可成对。 */
  waterRodeo?: boolean;
}

const SHELL_POINTS = [0, 0, 2, 4, 6, 8, 10];
const OCTOPUS_POINTS = [0, 0, 3, 6, 9, 12];
const PENGUIN_POINTS = [0, 1, 3, 5];
const SAILOR_POINTS = [0, 0, 5];

function at(table: readonly number[], index: number): number {
  return table[index] ?? 0;
}

export function scoreCards(
  cards: readonly CardRef[],
  options: ScoreOptions = {},
): ScoreBreakdown {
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
    jellyfish: 0,
    lobster: 0,
    castOfCrabs: 0,
    starfish: 0,
    seahorse: 0,
  };
  const colorCounts = Object.fromEntries(
    CARD_COLORS.map((color) => [color, 0]),
  ) as Record<CardColor, number>;

  for (const card of cards) {
    typeCounts[card.type] += 1;
    colorCounts[card.color] += 1;
  }

  const lobsterPairs = Math.min(typeCounts.lobster, typeCounts.crab);
  const crabPairs = Math.floor((typeCounts.crab - lobsterPairs) / 2);
  const swimmerPairs = Math.min(
    typeCounts.swimmer,
    typeCounts.shark + typeCounts.jellyfish,
  );
  const sharkPairs = options.waterRodeo
    ? Math.floor(Math.max(0, typeCounts.shark - Math.min(typeCounts.shark, typeCounts.swimmer)) / 2)
    : 0;
  const swimmerOnlyPairs = options.waterRodeo
    ? Math.floor(
        Math.max(
          0,
          typeCounts.swimmer - Math.min(typeCounts.swimmer, typeCounts.shark + typeCounts.jellyfish),
        ) / 2,
      )
    : 0;
  const pairs =
    crabPairs +
    lobsterPairs +
    Math.floor(typeCounts.boat / 2) +
    Math.floor(typeCounts.fish / 2) +
    swimmerPairs +
    sharkPairs +
    swimmerOnlyPairs;

  const collectionBase =
    (options.shellDouble ? typeCounts.shell * 2 : at(SHELL_POINTS, typeCounts.shell)) +
    (options.octopusOne ? typeCounts.octopus : at(OCTOPUS_POINTS, typeCounts.octopus)) +
    at(PENGUIN_POINTS, typeCounts.penguin) +
    at(SAILOR_POINTS, typeCounts.sailor);
  // Seahorse 可作为一张已有收集卡；只在有真实收集卡时生效，自动选最高分组合。
  let collection = collectionBase;
  if (options.seahorse && typeCounts.seahorse > 0) {
    const collectionWith = (type: 'shell' | 'octopus' | 'penguin' | 'sailor') => {
      const shell = typeCounts.shell + (type === 'shell' ? 1 : 0);
      const octopus = typeCounts.octopus + (type === 'octopus' ? 1 : 0);
      const penguin = typeCounts.penguin + (type === 'penguin' ? 1 : 0);
      const sailor = typeCounts.sailor + (type === 'sailor' ? 1 : 0);
      return (
        (options.shellDouble ? shell * 2 : at(SHELL_POINTS, shell)) +
        (options.octopusOne ? octopus : at(OCTOPUS_POINTS, octopus)) +
        at(PENGUIN_POINTS, penguin) +
        at(SAILOR_POINTS, sailor)
      );
    };
    collection = Math.max(
      collection,
      ...(['shell', 'octopus', 'penguin', 'sailor'] as const)
        .filter((type) => typeCounts[type] > 0)
        .map(collectionWith),
    );
  }

  const multipliers =
    typeCounts.lighthouse * typeCounts.boat +
    typeCounts.shoal * typeCounts.fish +
    typeCounts.colony * typeCounts.penguin * 2 +
    typeCounts.captain * typeCounts.sailor * 3 +
    typeCounts.castOfCrabs * typeCounts.crab;

  const starfish = (options.starfishTrioBonus ?? 0) * 2;

  const sortedColors = [...CARD_COLORS]
    .map((color) => ({ color, count: colorCounts[color] }))
    .filter((item) => item.count > 0)
    .sort((left, right) => right.count - left.count);

  const mermaidColors = sortedColors
    .slice(0, Math.min(typeCounts.mermaid, sortedColors.length))
    .map((item) => item.color);
  const mermaids = options.mermaidsScore === false
    ? 0
    : sortedColors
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
    starfish,
    cardPoints: collection + pairs + multipliers + mermaids + starfish,
    colorBonus,
    colorCounts,
    mermaidColors,
  };
}
