import type { CardRef } from '../core/cards';
import type { GameRules } from '../core/cards';
import type { DuoKind } from '../core/types';

const SAME_TYPE_DUOS = ['crab', 'boat', 'fish'] as const;

export interface DuoHint {
  kind: DuoKind;
  cards: [CardRef, CardRef];
}

export function isMixedDuo(kind: DuoKind): boolean {
  return (
    kind === 'shark-swimmer' ||
    kind === 'jellyfish-swimmer' ||
    kind === 'lobster-crab'
  );
}

export function findDuo(
  cards: readonly CardRef[],
  rules?: GameRules,
  extra?: { waterRodeo?: boolean },
): DuoHint | null {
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
  if (extra?.waterRodeo) {
    const sharks = cards.filter((card) => card.type === 'shark');
    if (sharks.length >= 2 && sharks[0] && sharks[1]) {
      return { kind: 'shark-pair', cards: [sharks[0], sharks[1]] };
    }
    const swimmers = cards.filter((card) => card.type === 'swimmer');
    if (swimmers.length >= 2 && swimmers[0] && swimmers[1]) {
      return { kind: 'swimmer-pair', cards: [swimmers[0], swimmers[1]] };
    }
  }
  if (rules?.extraSalt) {
    const lobster = cards.find((card) => card.type === 'lobster');
    const crab = cards.find((card) => card.type === 'crab');
    if (lobster && crab) {
      return { kind: 'lobster-crab', cards: [lobster, crab] };
    }
    const jellyfish = cards.find((card) => card.type === 'jellyfish');
    if (jellyfish && swimmer) {
      return { kind: 'jellyfish-swimmer', cards: [jellyfish, swimmer] };
    }
  }
  return null;
}

export function duoPartners(
  card: CardRef,
  cards: readonly CardRef[],
  rules?: GameRules,
  extra?: { waterRodeo?: boolean },
): CardRef[] {
  if (card.type === 'crab' || card.type === 'boat' || card.type === 'fish') {
    const same = cards.filter(
      (other) => other.cardId !== card.cardId && other.type === card.type,
    );
    if (rules?.extraSalt && card.type === 'crab') {
      return [
        ...same,
        ...cards.filter((other) => other.type === 'lobster'),
      ];
    }
    return same;
  }
  if (card.type === 'shark') {
    const result = cards.filter((other) => other.type === 'swimmer');
    if (extra?.waterRodeo) {
      result.push(
        ...cards.filter(
          (other) => other.cardId !== card.cardId && other.type === 'shark',
        ),
      );
    }
    return result;
  }
  if (card.type === 'swimmer') {
    const result = cards.filter((other) => other.type === 'shark');
    if (rules?.extraSalt) {
      result.push(...cards.filter((other) => other.type === 'jellyfish'));
    }
    if (extra?.waterRodeo) {
      result.push(
        ...cards.filter(
          (other) => other.cardId !== card.cardId && other.type === 'swimmer',
        ),
      );
    }
    return result;
  }
  if (card.type === 'lobster' && rules?.extraSalt) {
    return cards.filter((other) => other.type === 'crab');
  }
  if (card.type === 'jellyfish' && rules?.extraSalt) {
    return cards.filter((other) => other.type === 'swimmer');
  }
  return [];
}