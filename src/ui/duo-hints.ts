import type { CardRef } from '../core/cards';
import type { DuoKind } from '../core/types';

const SAME_TYPE_DUOS = ['crab', 'boat', 'fish'] as const;

export interface DuoHint {
  kind: DuoKind;
  cards: [CardRef, CardRef];
}

export function findDuo(cards: readonly CardRef[]): DuoHint | null {
  for (const type of SAME_TYPE_DUOS) {
    const matches = cards.filter((card) => card.type === type);
    if (matches.length >= 2 && matches[0] && matches[1]) {
      return { kind: type, cards: [matches[0], matches[1]] };
    }
  }
  const shark = cards.find((card) => card.type === 'shark');
  const swimmer = cards.find((card) => card.type === 'swimmer');
  if (shark && swimmer) {
    return { kind: 'shark-swimmer', cards: [shark, swimmer] };
  }
  return null;
}

export function duoPartners(card: CardRef, cards: readonly CardRef[]): CardRef[] {
  if (card.type === 'crab' || card.type === 'boat' || card.type === 'fish') {
    return cards.filter((other) => other.cardId !== card.cardId && other.type === card.type);
  }
  if (card.type === 'shark') {
    return cards.filter((other) => other.type === 'swimmer');
  }
  if (card.type === 'swimmer') {
    return cards.filter((other) => other.type === 'shark');
  }
  return [];
}