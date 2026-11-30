import { describe, expect, it } from 'vitest';
import { toUserError } from '../error-copy';

describe('toUserError', () => {
  it('maps known engine errors to Chinese copy', () => {
    expect(toUserError('cards do not form a duo')).toBe('这两张牌不能组成对子');
    expect(toUserError('need at least 7 card points')).toBe('卡牌分不足 7 分，不能宣言');
    expect(toUserError('need enough card points to declare')).toBe('卡牌分不足 7 分，不能宣言');
    expect(toUserError('invalid steal slot')).toBe('这张牌位已变化，请重新选择');
    expect(toUserError('not your steal choice')).toBe('现在轮到对方选择');
    expect(toUserError('not a steal participant')).toBe('你不在这次偷牌中');
    expect(toUserError('hermit crab: choose the other pile')).toBe('寄居蟹：请选择另一个弃牌堆');
    expect(toUserError('pile is empty')).toBe('这个弃牌堆是空的');
    expect(toUserError('starter already confirmed')).toBe('先手已经确认，请继续对局');
    expect(toUserError('no pepper event choice is pending')).toBe('当前没有等待选择的事件卡');
    expect(toUserError('coral reef event is not active for you')).toBe('珊瑚礁事件当前不适用于你');
    expect(toUserError('shell not in hand')).toBe('手牌里没有可用的贝壳');
    expect(toUserError('event is not available')).toBe('这张事件卡已经不可选择');
  });

  it('hides unknown errors behind a generic message', () => {
    expect(toUserError('something unexpected')).toBe('操作没有完成，请重试');
    expect(toUserError(undefined)).toBe('操作没有完成，请重试');
  });
});