import { CARD_COLORS, type CardColor, type CardType, type CardRef } from './cards';
import type { PublicPlayer, PublicState } from './types';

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

const COLLECTION_POINTS = {
  shell: [0, 0, 2, 4, 6, 8, 10],
  octopus: [0, 0, 3, 6, 9, 12],
  penguin: [0, 1, 3, 5],
  sailor: [0, 0, 5],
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

export function scoreOptionsForPlayer(
  state: Pick<PublicState, 'rules' | 'pepper'> & { players: readonly Pick<PublicPlayer, 'starfishTrios'>[] },
  seat: number,
): ScoreOptions {
  const has = (event: NonNullable<PublicState['pepper']>['active']) =>
    state.pepper?.active === event || state.pepper?.owners[seat] === event;
  return {
    seahorse: Boolean(state.rules?.extraSalt),
    starfishTrioBonus: state.players[seat]?.starfishTrios ?? 0,
    shellDouble: has('dance-shells'),
    octopusOne: has('kraken'),
    mermaidsScore: !has('tornado'),
    waterRodeo: has('water-rodeo'),
  };
}

function collectionPoints(type: Collector, count: number, options: ScoreOptions): number {
  if (type === 'shell' && options.shellDouble) return count * 2;
  if (type === 'octopus' && options.octopusOne) return count;
  return COLLECTION_POINTS[type][count] ?? 0;
}

type ScoreSources = {
  byCard: Map<string, CardScoreSource>;
  playedGroups: readonly (readonly CardRef[])[];
};
type DuoQuota = [first: CardType, second: CardType, count: number];

function duoQuotas(counts: Record<CardType, number>, waterRodeo?: boolean): DuoQuota[] {
  const lobsterPairs = Math.min(counts.lobster, counts.crab);
  // Jellyfish can only pair with swimmers. Reserve their partners before
  // matching sharks in Water Rodeo, where leftover sharks can pair together.
  const reservedSwimmers = waterRodeo ? Math.min(counts.jellyfish, counts.swimmer) : 0;
  const sharkSwimmerPairs = Math.min(counts.shark, counts.swimmer - reservedSwimmers);
  const jellyfishPairs = Math.min(counts.jellyfish, counts.swimmer - sharkSwimmerPairs);
  const quotas: DuoQuota[] = [
    ['lobster', 'crab', lobsterPairs],
    ['crab', 'crab', Math.floor((counts.crab - lobsterPairs) / 2)],
    ['boat', 'boat', Math.floor(counts.boat / 2)],
    ['fish', 'fish', Math.floor(counts.fish / 2)],
    ['shark', 'swimmer', sharkSwimmerPairs],
    ['jellyfish', 'swimmer', jellyfishPairs],
  ];
  if (waterRodeo) {
    quotas.push(
      ['shark', 'shark', Math.floor((counts.shark - sharkSwimmerPairs) / 2)],
      ['swimmer', 'swimmer', Math.floor((counts.swimmer - sharkSwimmerPairs - jellyfishPairs) / 2)],
    );
  }
  return quotas;
}

function duoPoints(quotas: readonly DuoQuota[]): number {
  return quotas.reduce((sum, [, , count]) => sum + count, 0);
}

function addDuoSources(
  cards: readonly CardRef[],
  sources: ScoreSources,
  counts: Record<CardType, number>,
  options: ScoreOptions,
  initialQuotas: DuoQuota[],
  points: number,
): void {
  const available = new Map(cards.map((card) => [card.cardId, card]));
  const attribute = (first: CardRef, second: CardRef) => {
    available.delete(first.cardId);
    available.delete(second.cardId);
    sources.byCard.set(first.cardId, { kind: 'duo', types: [first.type, second.type], points: 1 });
  };

  const remainingCounts = { ...counts };
  let quotas = initialQuotas;
  let remainingPoints = points;
  // Keep the displayed badge on a played group whenever the remaining cards
  // can still account for every other scoring pair.
  for (const group of sources.playedGroups) {
    const pair = group.filter((card) => card.type !== 'starfish');
    const [first, second] = pair;
    if (pair.length !== 2 || !first || !second || !available.has(first.cardId) || !available.has(second.cardId)) {
      continue;
    }
    if (!initialQuotas.some(([a, b]) =>
      (a === first.type && b === second.type) || (b === first.type && a === second.type))) {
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
      const second = rest.find((card) => card.type === secondType && card.cardId !== first?.cardId);
      if (!first || !second) break;
      attribute(first, second);
    }
  }
}

export function scoreCards(cards: readonly CardRef[], options: ScoreOptions = {}): ScoreBreakdown {
  return evaluateCards(cards, options);
}

export function scoreCardsWithSources(
  cards: readonly CardRef[],
  options: ScoreOptions = {},
  playedGroups: ScoreSources['playedGroups'] = [],
): { breakdown: ScoreBreakdown; byCard: ReadonlyMap<string, CardScoreSource> } {
  const byCard = new Map<string, CardScoreSource>();
  return { breakdown: evaluateCards(cards, options, { byCard, playedGroups }), byCard };
}

function evaluateCards(
  cards: readonly CardRef[],
  options: ScoreOptions,
  sources?: ScoreSources,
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

  const quotas = duoQuotas(typeCounts, options.waterRodeo);
  const pairs = duoPoints(quotas);

  let collection = 0;
  let seahorseBonus = 0;
  let seahorseType: Collector | undefined;
  for (const type of COLLECTORS) {
    const count = typeCounts[type];
    const points = collectionPoints(type, count, options);
    collection += points;
    if (options.seahorse && typeCounts.seahorse > 0 && count > 0) {
      const bonus = collectionPoints(type, count + 1, options) - points;
      if (bonus > seahorseBonus) {
        seahorseBonus = bonus;
        seahorseType = type;
      }
    }
    if (!sources || points === 0) continue;
    if ((type === 'shell' && options.shellDouble) || (type === 'octopus' && options.octopusOne)) {
      for (const card of cards) {
        if (card.type === type) sources.byCard.set(card.cardId, { kind: 'pepper', type, points: points / count });
      }
    } else {
      const representative = cards.find((card) => card.type === type);
      if (representative) sources.byCard.set(representative.cardId, { kind: 'collection', type, count, points });
    }
  }
  collection += seahorseBonus;
  if (sources && seahorseType) {
    const seahorse = cards.find((card) => card.type === 'seahorse');
    if (seahorse) sources.byCard.set(seahorse.cardId, { kind: 'seahorse', type: seahorseType, points: seahorseBonus });
  }

  let multipliers = 0;
  for (const [multiplier, type, perCard] of MULTIPLIERS) {
    const count = typeCounts[type];
    const points = count * perCard;
    multipliers += typeCounts[multiplier] * points;
    if (sources && points > 0) {
      for (const card of cards) {
        if (card.type === multiplier) sources.byCard.set(card.cardId, { kind: 'multiplier', type, count, perCard, points });
      }
    }
  }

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

  if (sources) {
    if (pairs > 0) addDuoSources(cards, sources, typeCounts, options, quotas, pairs);
    if (mermaids > 0) {
      const mermaidCards = cards.filter((card) => card.type === 'mermaid');
      mermaidColors.forEach((color, index) => {
        const card = mermaidCards[index];
        if (card) sources.byCard.set(card.cardId, { kind: 'mermaid', color, points: colorCounts[color] });
      });
    }
    if (starfish > 0) {
      const playedStarfish = new Set(sources.playedGroups.filter((group) => group.length === 3).flat()
        .filter((card) => card.type === 'starfish').map((card) => card.cardId));
      const starfishCards = cards.filter((card) => card.type === 'starfish')
        .sort((a, b) => Number(playedStarfish.has(b.cardId)) - Number(playedStarfish.has(a.cardId)));
      for (const card of starfishCards.slice(0, options.starfishTrioBonus)) {
        sources.byCard.set(card.cardId, { kind: 'starfish', points: 2 });
      }
    }
  }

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
