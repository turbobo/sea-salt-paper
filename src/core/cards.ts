export const CARD_TYPES = [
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
};
