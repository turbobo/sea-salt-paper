import { describe, expect, it } from 'vitest';
import type { PublicPlayer } from '../../core/types';
import type { GameLogEntry } from '../../core/types';
import { formatLogEntry } from '../log-copy';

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

function entry(overrides: Partial<GameLogEntry>): GameLogEntry {
  return { id: 1, round: 1, kind: 'draw-deck', seat: 0, ...overrides };
}

describe('game log copy', () => {
  it('describes draw and discard entries', () => {
    expect(formatLogEntry(entry({ kind: 'draw-deck' }), players).title).toContain('从牌库抽 2 选 1');
    expect(formatLogEntry(entry({ kind: 'draw-deck', count: 1 }), players).title).toContain('从牌库抽 1 张');
    expect(formatLogEntry(entry({ kind: 'draw-deck', count: 1 }), players).sub).not.toContain('弃 1 张');
    expect(
      formatLogEntry(
        entry({ kind: 'discard', card: { cardId: 'x', type: 'boat', color: 'lightBlue' } }),
        players,
      ).sub,
    ).toBe('船（浅蓝）');
  });

  it('describes duo effects with targets', () => {
    const copy = formatLogEntry(
      entry({ kind: 'play-duo', duo: 'shark-swimmer', effect: 'steal', targetSeat: 2 }),
      players,
    );
    expect(copy.title).toContain('鲨鱼 + 游泳者');
    expect(copy.sub).toContain('小美');
  });

  it('describes declares and auto play', () => {
    expect(formatLogEntry(entry({ kind: 'declare', mode: 'stop' }), players).title).toContain('停手');
    expect(formatLogEntry(entry({ kind: 'auto-play', seat: 1 }), players).title).toContain('阿福 离线超时');
  });
});

  it('describes crab pile, public top and private deeper cards', () => {
    const top = formatLogEntry(
      entry({
        kind: 'crab-pick',
        pile: 1,
        card: { cardId: 'x', type: 'shell', color: 'yellow' },
      }),
      players,
    );
    expect(top.title).toContain('弃牌堆 · 贰');
    expect(top.sub).toContain('牌面公开');
    const hidden = formatLogEntry(entry({ kind: 'crab-pick', pile: 0 }), players);
    expect(hidden.title).toContain('弃牌堆 · 壹');
    expect(hidden.sub).toContain('牌面不公开');
  });
