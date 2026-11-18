import { describe, expect, it } from 'vitest';
import type { CardRef } from '../../core/cards';
import type { LastEffect, PublicPlayer } from '../../core/types';
import { findObtainedCard, resolveObtainedTag } from '../obtain-source';

function card(cardId: string): CardRef {
  return { cardId, type: 'octopus', color: 'deepBlue' };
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

const players = [player(0, '你'), player(1, '阿福'), player(2, '小美')];

describe('obtain source', () => {
  it('detects the single card added to the hand', () => {
    const previous = new Set(['a', 'b']);
    expect(findObtainedCard(previous, [card('a'), card('b'), card('c')])?.cardId).toBe('c');
  });

  it('ignores hand shrinkage, replacement and multi-card changes', () => {
    const previous = new Set(['a', 'b']);
    expect(findObtainedCard(previous, [card('a')])).toBeNull();
    expect(findObtainedCard(previous, [card('a'), card('c')])).toBeNull();
    expect(findObtainedCard(previous, [card('a'), card('c'), card('d')])).toBeNull();
    expect(findObtainedCard(new Set(), [card('a')])).not.toBeNull();
  });

  it('labels effects by their card id and effect type', () => {
    const drawn = card('fish-1');
    expect(resolveObtainedTag(drawn, { type: 'fish-draw', seat: 0, card: drawn }, 'turn-action', players)).toBe(
      '入手 · 从牌库抽到',
    );
    expect(resolveObtainedTag(drawn, { type: 'crab-take', seat: 0, card: drawn }, 'turn-action', players)).toBe(
      '入手 · 翻堆取到',
    );
    expect(
      resolveObtainedTag(drawn, { type: 'steal', seat: 0, card: drawn, fromSeat: 1 }, 'turn-action', players),
    ).toBe('偷到 · 从阿福手中');
  });

  it('falls back to the previous phase when no effect matches', () => {
    const kept = card('kept-1');
    expect(resolveObtainedTag(kept, null, 'turn-choice', players)).toBe('入手 · 从牌库抽到');
    expect(resolveObtainedTag(kept, null, 'turn-draw', players)).toBe('入手 · 从弃牌堆拿到');
    expect(resolveObtainedTag(kept, null, 'turn-action', players)).toBe('入手');
  });

  it('ignores a stale effect carrying another card', () => {
    const obtained = card('new-1');
    const stale: LastEffect = { type: 'fish-draw', seat: 0, card: card('old-1') };
    expect(resolveObtainedTag(obtained, stale, 'turn-draw', players)).toBe('入手 · 从弃牌堆拿到');
  });
});