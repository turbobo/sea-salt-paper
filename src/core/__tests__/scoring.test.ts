import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../cards';
import { scoreCards, scoreCardsWithSources } from '../scoring';

let seq = 0;

function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_s${seq}`, type, color };
}

function cards(type: CardType, count: number, color: CardColor = 'deepBlue'): CardRef[] {
  return Array.from({ length: count }, () => card(type, color));
}

describe('scoring', () => {
  it('scores empty hand as zero', () => {
    const score = scoreCards([]);
    expect(score.cardPoints).toBe(0);
    expect(score.colorBonus).toBe(0);
  });

  it('scores collector ladders', () => {
    expect(scoreCards(cards('shell', 1)).collection).toBe(0);
    expect(scoreCards(cards('shell', 2)).collection).toBe(2);
    expect(scoreCards(cards('shell', 3)).collection).toBe(4);
    expect(scoreCards(cards('shell', 6)).collection).toBe(10);
    expect(scoreCards(cards('octopus', 2)).collection).toBe(3);
    expect(scoreCards(cards('octopus', 5)).collection).toBe(12);
    expect(scoreCards(cards('penguin', 1)).collection).toBe(1);
    expect(scoreCards(cards('penguin', 3)).collection).toBe(5);
    expect(scoreCards(cards('sailor', 1)).collection).toBe(0);
    expect(scoreCards(cards('sailor', 2)).collection).toBe(5);
  });

  it('scores pairs including shark and swimmer', () => {
    const score = scoreCards([
      ...cards('crab', 3),
      ...cards('boat', 2),
      ...cards('fish', 1),
      card('shark'),
      card('swimmer'),
    ]);
    expect(score.pairs).toBe(1 + 1 + 0 + 1);
  });

  it('applies multipliers without counting their own type', () => {
    const score = scoreCards([
      ...cards('boat', 4),
      card('lighthouse'),
      ...cards('fish', 3),
      card('shoal'),
    ]);
    expect(score.pairs).toBe(2 + 1);
    expect(score.multipliers).toBe(4 + 3);
    expect(score.cardPoints).toBe(2 + 1 + 4 + 3);
  });

  it('scores mermaids with distinct colors', () => {
    const score = scoreCards([
      ...cards('mermaid', 2, 'white'),
      ...cards('fish', 4, 'lightBlue'),
      ...cards('shell', 3, 'green'),
    ]);
    expect(score.mermaids).toBe(4 + 3);
    expect(score.mermaidColors).toEqual(['lightBlue', 'green']);
  });

  it('computes color bonus from the most frequent color', () => {
    const score = scoreCards([
      ...cards('crab', 3, 'yellow'),
      ...cards('fish', 2, 'green'),
    ]);
    expect(score.colorBonus).toBe(3);
  });

  it('counts mermaids as white for colors', () => {
    const score = scoreCards([...cards('mermaid', 3, 'white'), card('fish', 'lightBlue')]);
    expect(score.colorCounts.white).toBe(3);
  });

  it('keeps score totals and attributes all card points', () => {
    const allCards = [
      ...cards('crab', 3, 'yellow'),
      ...cards('boat', 2, 'deepBlue'),
      ...cards('fish', 2, 'lightBlue'),
      card('lighthouse'),
      card('mermaid', 'white'),
    ];
    const plain = scoreCards(allCards);
    const { breakdown, byCard } = scoreCardsWithSources(allCards);
    expect(breakdown).toEqual(plain);
    const attributed = [...byCard.values()].reduce(
      (sum, source) => sum + source.points,
      0,
    );
    expect(attributed).toBe(breakdown.cardPoints);
    expect([...byCard.keys()].every((cardId) =>
      allCards.some((item) => item.cardId === cardId),
    )).toBe(true);
  });

  it('attributes a mixed pair to one of its cards', () => {
    const shark = card('shark');
    const swimmer = card('swimmer');
    const { breakdown, byCard } = scoreCardsWithSources([shark, swimmer]);
    expect(breakdown.pairs).toBe(1);
    expect(byCard.get(shark.cardId)).toMatchObject({
      kind: 'duo',
      types: ['shark', 'swimmer'],
      points: 1,
    });
  });
});
