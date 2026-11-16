import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import type { LastEffect, PublicPlayer } from '../../core/types';
import { formatPrivateEffect } from '../effect-copy';

let serial = 0;
function card(type: CardType, color: CardColor = 'yellow'): CardRef {
  serial += 1;
  return { cardId: `${type}-${serial}`, type, color };
}
function player(seat: number, name: string): PublicPlayer {
  return {
    seat,
    name,
    handCount: 0,
    table: [],
    revealedHand: null,
    score: 0,
    connected: true,
    protected: false,
  };
}
const players = [player(0, '阿福'), player(1, '小美')];

describe('private effect copy', () => {
  it('describes fish draw and crab take', () => {
    expect(
      formatPrivateEffect({ type: 'fish-draw', seat: 0, card: card('fish') }, 0, players),
    ).toContain('从牌库抽到「鱼（黄）」');
    expect(
      formatPrivateEffect({ type: 'crab-take', seat: 0, card: card('crab') }, 0, players),
    ).toContain('从弃牌堆拿到');
  });

  it('describes both sides of a steal', () => {
    const effect: LastEffect = { type: 'steal', seat: 0, fromSeat: 1, card: card('boat') };
    expect(formatPrivateEffect(effect, 0, players)).toContain('从小美手中偷到');
    expect(formatPrivateEffect(effect, 1, players)).toContain('被阿福偷走了');
  });
});