export const BASE_CARD_TYPES = [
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
] as const;

export const EXTRA_SALT_CARD_TYPES = [
  'jellyfish',
  'lobster',
  'castOfCrabs',
  'starfish',
  'seahorse',
] as const;

export const CARD_TYPES = [...BASE_CARD_TYPES, ...EXTRA_SALT_CARD_TYPES] as const;

export type BaseCardType = (typeof BASE_CARD_TYPES)[number];
export type ExtraSaltCardType = (typeof EXTRA_SALT_CARD_TYPES)[number];
export type CardType = (typeof CARD_TYPES)[number];

export const CARD_COLORS = [
  'deepBlue',
  'lightBlue',
  'black',
  'yellow',
  'green',
  'white',
  'purple',
  'gray',
  'lightOrange',
  'pink',
  'orange',
] as const;

export type CardColor = (typeof CARD_COLORS)[number];

export type ColorGlyph =
  | 'circleFilled'
  | 'circleHollow'
  | 'triangle'
  | 'star'
  | 'diamond'
  | 'diamondHollow'
  | 'cross'
  | 'square'
  | 'triHollow'
  | 'heart'
  | 'burst';

export interface CardColorMeta {
  id: CardColor;
  glyph: ColorGlyph;
  ink: '#FFFFFF' | '#1E2A32';
}

export type CardCategory = 'duo' | 'collector' | 'special' | 'multiplier';

export interface CardTypeMeta {
  id: CardType;
  total: number;
  category: CardCategory;
}

export const COLOR_META: Record<CardColor, CardColorMeta> = {
  deepBlue: { id: 'deepBlue', glyph: 'circleFilled', ink: '#FFFFFF' },
  lightBlue: { id: 'lightBlue', glyph: 'circleHollow', ink: '#1E2A32' },
  black: { id: 'black', glyph: 'triangle', ink: '#FFFFFF' },
  yellow: { id: 'yellow', glyph: 'star', ink: '#1E2A32' },
  green: { id: 'green', glyph: 'diamond', ink: '#FFFFFF' },
  white: { id: 'white', glyph: 'diamondHollow', ink: '#1E2A32' },
  purple: { id: 'purple', glyph: 'cross', ink: '#FFFFFF' },
  gray: { id: 'gray', glyph: 'square', ink: '#1E2A32' },
  lightOrange: { id: 'lightOrange', glyph: 'triHollow', ink: '#1E2A32' },
  pink: { id: 'pink', glyph: 'heart', ink: '#1E2A32' },
  orange: { id: 'orange', glyph: 'burst', ink: '#FFFFFF' },
};

export const TYPE_META: Record<CardType, CardTypeMeta> = {
  crab: { id: 'crab', total: 9, category: 'duo' },
  boat: { id: 'boat', total: 8, category: 'duo' },
  fish: { id: 'fish', total: 7, category: 'duo' },
  shark: { id: 'shark', total: 5, category: 'duo' },
  swimmer: { id: 'swimmer', total: 5, category: 'duo' },
  shell: { id: 'shell', total: 6, category: 'collector' },
  octopus: { id: 'octopus', total: 5, category: 'collector' },
  penguin: { id: 'penguin', total: 3, category: 'collector' },
  sailor: { id: 'sailor', total: 2, category: 'collector' },
  mermaid: { id: 'mermaid', total: 4, category: 'special' },
  lighthouse: { id: 'lighthouse', total: 1, category: 'multiplier' },
  shoal: { id: 'shoal', total: 1, category: 'multiplier' },
  colony: { id: 'colony', total: 1, category: 'multiplier' },
  captain: { id: 'captain', total: 1, category: 'multiplier' },
  jellyfish: { id: 'jellyfish', total: 2, category: 'special' },
  lobster: { id: 'lobster', total: 1, category: 'special' },
  castOfCrabs: { id: 'castOfCrabs', total: 1, category: 'multiplier' },
  starfish: { id: 'starfish', total: 3, category: 'special' },
  seahorse: { id: 'seahorse', total: 1, category: 'collector' },
};

export interface CardRef {
  cardId: string;
  type: CardType;
  color: CardColor;
}

/**
 * 官方 58 张，BGA 颜色助手合计 59；当前口径将黑色暂定为 7 张，待实体卡核对。
 * 调整 COLOR_QUOTA 即可，validate-cards 会校验总数、类型数与颜色数。
 */
export const COLOR_QUOTA: Record<CardColor, number> = {
  deepBlue: 9,
  lightBlue: 9,
  black: 7,
  yellow: 8,
  green: 6,
  white: 4,
  purple: 4,
  gray: 4,
  lightOrange: 3,
  pink: 3,
  orange: 1,
};

const MERMAID_TOTAL = TYPE_META.mermaid.total;

function interleaveColors(quota: Record<CardColor, number>): CardColor[] {
  const remaining = { ...quota };
  const result: CardColor[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const color of CARD_COLORS) {
      if (remaining[color] > 0) {
        result.push(color);
        remaining[color] -= 1;
        added = true;
      }
    }
  }
  return result;
}

function buildCards(): CardRef[] {
  const quota = { ...COLOR_QUOTA, white: COLOR_QUOTA.white - MERMAID_TOTAL };
  const pool = interleaveColors(quota);
  const cards: CardRef[] = [];
  let poolIndex = 0;

  for (const type of BASE_CARD_TYPES) {
    const total = TYPE_META[type].total;
    for (let index = 1; index <= total; index += 1) {
      const color: CardColor | undefined =
        type === 'mermaid' ? 'white' : pool[poolIndex];
      if (!color) {
        throw new Error(`color pool exhausted at ${type} #${index}`);
      }
      if (type !== 'mermaid') {
        poolIndex += 1;
      }
      cards.push({
        cardId: `${type}_${String(index).padStart(2, '0')}`,
        type,
        color,
      });
    }
  }

  return cards;
}

export const CARDS: CardRef[] = buildCards();

/** Extra Salt 8 张；颜色为电子版临时配色，正式卡面待实体卡/官方素材核对。 */
export const EXTRA_SALT_CARDS: CardRef[] = [
  { cardId: 'jellyfish_01', type: 'jellyfish', color: 'lightBlue' },
  { cardId: 'jellyfish_02', type: 'jellyfish', color: 'pink' },
  { cardId: 'lobster_01', type: 'lobster', color: 'orange' },
  { cardId: 'castOfCrabs_01', type: 'castOfCrabs', color: 'deepBlue' },
  { cardId: 'starfish_01', type: 'starfish', color: 'yellow' },
  { cardId: 'starfish_02', type: 'starfish', color: 'lightOrange' },
  { cardId: 'starfish_03', type: 'starfish', color: 'purple' },
  { cardId: 'seahorse_01', type: 'seahorse', color: 'green' },
];

export type StealMode = 'random' | 'veil' | 'open';

export interface GameRules {
  extraSalt: boolean;
  extraPepper: boolean;
  /** 偷牌交互：random 保持立即随机；veil/open 进入偷牌仪式。 */
  stealMode?: StealMode;
}

export const BASE_RULES: GameRules = {
  extraSalt: false,
  extraPepper: false,
  stealMode: 'random',
};

export function hasExtraSalt(rules: GameRules | undefined): boolean {
  return Boolean(rules?.extraSalt);
}

export function deckForRules(rules: GameRules | undefined): CardRef[] {
  return hasExtraSalt(rules) ? [...CARDS, ...EXTRA_SALT_CARDS] : CARDS;
}
