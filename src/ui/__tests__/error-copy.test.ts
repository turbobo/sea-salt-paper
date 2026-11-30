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
  });

  it('hides unknown errors behind a generic message', () => {
    expect(toUserError('something unexpected')).toBe('操作没有完成，请重试');
    expect(toUserError(undefined)).toBe('操作没有完成，请重试');
  });
});