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
});

describe('score sources', () => {
  it('updates each mermaid with a distinct color and leaves the settlement bonus separate', () => {
    const mermaid = card('mermaid', 'white');
    const other = card('mermaid', 'white');
    expect(scoreCardsWithSources([mermaid]).byCard.get(mermaid.cardId)).toEqual({
      kind: 'mermaid', color: 'white', points: 1,
    });
    const hand = [mermaid, other, ...cards('crab', 4, 'yellow'), ...cards('shell', 3, 'green')];
    const { byCard, breakdown } = scoreCardsWithSources(hand);
    expect(byCard.get(mermaid.cardId)).toEqual({ kind: 'mermaid', color: 'yellow', points: 4 });
    expect(byCard.get(other.cardId)).toEqual({ kind: 'mermaid', color: 'green', points: 3 });
    expect(breakdown.cardPoints).toBe(13);
    expect(breakdown.colorBonus).toBe(4);
    expect([...byCard.values()].reduce((sum, source) => sum + source.points, 0)).toBe(breakdown.cardPoints);
    expect(scoreCardsWithSources(hand, { mermaidsScore: false }).byCard.has(mermaid.cardId)).toBe(false);
  });

  it('marks one card per set and marks the sea horse and multipliers on their own cards', () => {
    const penguins = cards('penguin', 2);
    const colony = card('colony');
    const seahorse = card('seahorse');
    const hand = [...penguins, colony, seahorse];
    const { breakdown, byCard } = scoreCardsWithSources(hand, { seahorse: true });
    expect(breakdown.cardPoints).toBe(9);
    expect([...byCard.values()]).toEqual(expect.arrayContaining([
      { kind: 'collection', type: 'penguin', count: 2, points: 3 },
      { kind: 'multiplier', type: 'penguin', count: 2, perCard: 2, points: 4 },
      { kind: 'seahorse', type: 'penguin', points: 2 },
    ]));
    expect(byCard.size).toBe(3);
  });

  it('attributes both a played duo and the trio bonus without moving the badge to a competing hand card', () => {
    const playedStarfish = card('starfish');
    const crabs = cards('crab', 2);
    const trio = [...crabs, playedStarfish];
    const lobster = card('lobster');
    const handStarfish = card('starfish');
    const { byCard, breakdown } = scoreCardsWithSources(
      [lobster, handStarfish, ...trio], { starfishTrioBonus: 1 }, [trio],
    );
    expect(breakdown.cardPoints).toBe(3);
    expect([...byCard.values()]).toContainEqual({ kind: 'duo', types: ['crab', 'crab'], points: 1 });
    expect(byCard.get(playedStarfish.cardId)).toEqual({ kind: 'starfish', points: 2 });
    expect(byCard.has(lobster.cardId)).toBe(false);
    expect(byCard.has(handStarfish.cardId)).toBe(false);
  });

  it('counts two legal Water Rodeo duos where matching shark and swimmer first would count one', () => {
    const jellyfishDuo = [card('jellyfish'), card('swimmer')];
    const sharkDuo = cards('shark', 2);
    const hand = [...jellyfishDuo, ...sharkDuo];
    const { breakdown, byCard } = scoreCardsWithSources(hand, { waterRodeo: true }, [jellyfishDuo, sharkDuo]);
    expect(scoreCards(hand, { waterRodeo: true }).pairs).toBe(2);
    expect(breakdown.pairs).toBe(2);
    expect([...byCard.values()]).toEqual([
      { kind: 'duo', types: ['jellyfish', 'swimmer'], points: 1 },
      { kind: 'duo', types: ['shark', 'shark'], points: 1 },
    ]);
  });

  it('attributes point-changing Pepper events to each affected card', () => {
    const affected = [...cards('shell', 2), card('octopus')];
    const { breakdown, byCard } = scoreCardsWithSources(affected, { shellDouble: true, octopusOne: true });
    expect(breakdown.cardPoints).toBe(5);
    expect([...byCard.values()].map((source) => [source.kind, source.points])).toEqual([
      ['pepper', 2], ['pepper', 2], ['pepper', 1],
    ]);
  });
});
