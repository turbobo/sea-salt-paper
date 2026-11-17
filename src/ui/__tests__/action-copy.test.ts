import { describe, expect, it } from 'vitest';
import type { GameLogEntry, PublicPlayer } from '../../core/types';
import { formatActionNotice } from '../action-copy';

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

function entry(overrides: Partial<GameLogEntry>): GameLogEntry {
  return { id: 1, round: 1, kind: 'draw-deck', seat: 0, ...overrides };
}

describe('action notice copy', () => {
  it('describes taking a discard top with its pile', () => {
    const copy = formatActionNotice(
      entry({ kind: 'take-discard', pile: 1, card: { cardId: 'x', type: 'octopus', color: 'purple' } }),
      players,
    );
    expect(copy?.title).toBe('阿福 取走 弃牌堆 · 贰 的顶牌');
    expect(copy?.sub).toContain('章鱼（紫）');
  });

  it('describes drawing two cards without revealing them', () => {
    const copy = formatActionNotice(entry({ kind: 'draw-deck' }), players);
    expect(copy?.title).toBe('阿福 从牌库抽了 2 张');
    expect(copy?.sub).toContain('不公开');
  });

  it('describes taking the last deck card when only one remains', () => {
    const copy = formatActionNotice(entry({ kind: 'draw-deck', count: 1 }), players);
    expect(copy?.title).toBe('阿福 抽走牌库最后 1 张');
    expect(copy?.sub).toContain('直接加入手牌');
  });

  it('describes discarding to a pile and ignores non-action entries', () => {
    const copy = formatActionNotice(
      entry({ kind: 'discard', pile: 0, card: { cardId: 'y', type: 'boat', color: 'lightBlue' } }),
      players,
    );
    expect(copy?.title).toBe('阿福 弃 船（浅蓝） 到 弃牌堆 · 壹');
    expect(formatActionNotice(entry({ kind: 'play-duo' }), players)).toBeNull();
  });
});
