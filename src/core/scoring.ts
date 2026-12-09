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

export type CardScoreSource = { points: number } & (
  | { kind: 'duo'; types: readonly [CardType, CardType] }
  | { kind: 'collection'; type: Collector; count: number }
  | { kind: 'pepper'; type: 'shell' | 'octopus' }
  | { kind: 'seahorse'; type: Collector }
  | { kind: 'multiplier'; type: CardType; count: number; perCard: number }
  | { kind: 'mermaid'; color: CardColor }
  | { kind: 'starfish' }
);

const SHELL_POINTS = [0, 0, 2, 4, 6, 8, 10];
const OCTOPUS_POINTS = [0, 0, 3, 6, 9, 12];
const PENGUIN_POINTS = [0, 1, 3, 5];
const SAILOR_POINTS = [0, 0, 5];
const COLLECTION_POINTS = {
  shell: SHELL_POINTS,
  octopus: OCTOPUS_POINTS,
  penguin: PENGUIN_POINTS,
  sailor: SAILOR_POINTS,
};
type Collector = keyof typeof COLLECTION_POINTS;
const COLLECTORS = Object.keys(COLLECTION_POINTS) as Collector[];
const MULTIPLIERS = [
  ['lighthouse', 'boat', 1],
  ['shoal', 'fish', 1],
  ['colony', 'penguin', 2],
  ['captain', 'sailor', 3],
  ['castOfCrabs', 'crab', 1],
] as const;
type DuoQuota = [first: CardType, second: CardType, count: number];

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

function countTypes(cards: readonly CardRef[]): Record<CardType, number> {
  const counts = Object.fromEntries(
    [
      'crab',
      'boat',
      'fish',
      'shark',
      'swimmer',
      'shell',
      'octopus',
      'penguin',
      'sailor',
      'mermaid',
      'lighthouse',
      'shoal',
      'colony',
      'captain',
      'jellyfish',
      'lobster',
      'castOfCrabs',
      'starfish',
      'seahorse',
    ].map((type) => [type, 0]),
  ) as Record<CardType, number>;
  for (const card of cards) {
    counts[card.type] += 1;
  }
  return counts;
}

function collectionPointsFor(
  type: Collector,
  count: number,
  options: ScoreOptions,
): number {
  if (type === 'shell' && options.shellDouble) return count * 2;
  if (type === 'octopus' && options.octopusOne) return count;
  return COLLECTION_POINTS[type][count] ?? 0;
}

function duoQuotas(
  counts: Record<CardType, number>,
  waterRodeo?: boolean,
): DuoQuota[] {
  const lobsterPairs = Math.min(counts.lobster, counts.crab);
  const sharkSwimmer = Math.min(counts.shark, counts.swimmer);
  const jellyfishSwimmer = Math.min(
    counts.jellyfish,
    counts.swimmer - sharkSwimmer,
  );
  const quotas: DuoQuota[] = [
    ['lobster', 'crab', lobsterPairs],
    ['crab', 'crab', Math.floor((counts.crab - lobsterPairs) / 2)],
    ['boat', 'boat', Math.floor(counts.boat / 2)],
    ['fish', 'fish', Math.floor(counts.fish / 2)],
    ['shark', 'swimmer', sharkSwimmer],
    ['jellyfish', 'swimmer', jellyfishSwimmer],
  ];
  if (waterRodeo) {
    quotas.push(
      ['shark', 'shark', Math.floor((counts.shark - sharkSwimmer) / 2)],
      [
        'swimmer',
        'swimmer',
        Math.floor(
          (counts.swimmer - sharkSwimmer - jellyfishSwimmer) / 2,
        ),
      ],
    );
  }
  return quotas;
}

function duoPoints(quotas: readonly DuoQuota[]): number {
  return quotas.reduce((sum, [, , count]) => sum + count, 0);
}

function addDuoSources(
  cards: readonly CardRef[],
  byCard: Map<string, CardScoreSource>,
  counts: Record<CardType, number>,
  options: ScoreOptions,
  initialQuotas: DuoQuota[],
  points: number,
  playedGroups: readonly (readonly CardRef[])[],
): void {
  const available = new Map(cards.map((card) => [card.cardId, card]));
  const attribute = (first: CardRef, second: CardRef) => {
    available.delete(first.cardId);
    available.delete(second.cardId);
    byCard.set(first.cardId, {
      kind: 'duo',
      types: [first.type, second.type],
      points: 1,
    });
  };

  const remainingCounts = { ...counts };
  let quotas = initialQuotas;
  let remainingPoints = points;
  // 已打出的对子优先显示在桌面上；只要剩余牌还能解释其他对子，就保留该归因。
  for (const group of playedGroups) {
    const pair = group.filter((card) => card.type !== 'starfish');
    const [first, second] = pair;
    if (
      pair.length !== 2 ||
      !first ||
      !second ||
      !available.has(first.cardId) ||
      !available.has(second.cardId)
    ) {
      continue;
    }
    if (
      !initialQuotas.some(
        ([a, b]) =>
          (a === first.type && b === second.type) ||
          (b === first.type && a === second.type),
      )
    ) {
      continue;
    }
    remainingCounts[first.type] -= 1;
    remainingCounts[second.type] -= 1;
    const nextQuotas = duoQuotas(remainingCounts, options.waterRodeo);
    if (duoPoints(nextQuotas) === remainingPoints - 1) {
      quotas = nextQuotas;
      remainingPoints -= 1;
      attribute(first, second);
    } else {
      remainingCounts[first.type] += 1;
      remainingCounts[second.type] += 1;
    }
  }

  for (const [firstType, secondType, count] of quotas) {
    for (let index = 0; index < count; index += 1) {
      const rest = [...available.values()];
      const first = rest.find((card) => card.type === firstType);
      const second = rest.find(
        (card) =>
          card.type === secondType && card.cardId !== first?.cardId,
      );
      if (!first || !second) break;
      attribute(first, second);
    }
  }
}

export function scoreCardsWithSources(
  cards: readonly CardRef[],
  options: ScoreOptions = {},
  playedGroups: readonly (readonly CardRef[])[] = [],
): {
  breakdown: ScoreBreakdown;
  byCard: ReadonlyMap<string, CardScoreSource>;
} {
  const breakdown = scoreCards(cards, options);
  const byCard = new Map<string, CardScoreSource>();
  const counts = countTypes(cards);

  if (breakdown.pairs > 0) {
    addDuoSources(
      cards,
      byCard,
      counts,
      options,
      duoQuotas(counts, options.waterRodeo),
      breakdown.pairs,
      playedGroups,
    );
  }

  let seahorseBonus = 0;
  let seahorseType: Collector | undefined;
  for (const type of COLLECTORS) {
    const count = counts[type];
    const points = collectionPointsFor(type, count, options);
    if (points > 0) {
      if (
        (type === 'shell' && options.shellDouble) ||
        (type === 'octopus' && options.octopusOne)
      ) {
        for (const card of cards) {
          if (card.type === type) {
            byCard.set(card.cardId, {
              kind: 'pepper',
              type,
              points: points / count,
            });
          }
        }
      } else {
        const representative = cards.find((card) => card.type === type);
        if (representative) {
          byCard.set(representative.cardId, {
            kind: 'collection',
            type,
            count,
            points,
          });
        }
      }
    }
    if (options.seahorse && counts.seahorse > 0 && count > 0) {
      const bonus = collectionPointsFor(type, count + 1, options) - points;
      if (bonus > seahorseBonus) {
        seahorseBonus = bonus;
        seahorseType = type;
      }
    }
  }
  if (seahorseType) {
    const seahorse = cards.find((card) => card.type === 'seahorse');
    if (seahorse) {
      byCard.set(seahorse.cardId, {
        kind: 'seahorse',
        type: seahorseType,
        points: seahorseBonus,
      });
    }
  }

  for (const [multiplier, type, perCard] of MULTIPLIERS) {
    const count = counts[type];
    const points = count * perCard;
    if (points === 0) continue;
    for (const card of cards) {
      if (card.type === multiplier) {
        byCard.set(card.cardId, {
          kind: 'multiplier',
          type,
          count,
          perCard,
          points,
        });
      }
    }
  }

  if (breakdown.mermaids > 0) {
    const mermaidCards = cards.filter((card) => card.type === 'mermaid');
    breakdown.mermaidColors.forEach((color, index) => {
      const card = mermaidCards[index];
      if (card) {
        byCard.set(card.cardId, {
          kind: 'mermaid',
          color,
          points: breakdown.colorCounts[color],
        });
      }
    });
  }

  if (breakdown.starfish > 0) {
    const playedStarfish = new Set(
      playedGroups
        .filter((group) => group.length === 3)
        .flat()
        .filter((card) => card.type === 'starfish')
        .map((card) => card.cardId),
    );
    const starfishCards = cards
      .filter((card) => card.type === 'starfish')
      .sort(
        (left, right) =>
          Number(playedStarfish.has(right.cardId)) -
          Number(playedStarfish.has(left.cardId)),
      );
    for (const card of starfishCards.slice(0, options.starfishTrioBonus ?? 0)) {
      byCard.set(card.cardId, { kind: 'starfish', points: 2 });
    }
  }

  return { breakdown, byCard };
}
