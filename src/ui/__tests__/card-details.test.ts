import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import { getCardDetail } from '../card-details';

let serial = 0;

function card(type: CardType, color: CardColor = 'white'): CardRef {
  serial += 1;
  return { cardId: `${type}-${serial}`, type, color };
}

function many(type: CardType, count: number, color: CardColor = 'white'): CardRef[] {
  return Array.from({ length: count }, () => card(type, color));
}

describe('getCardDetail', () => {
  it('贝壳按张数给出当前分与满档分', () => {
    const shell = card('shell', 'lightOrange');
    const detail = getCardDetail(shell, [shell, ...many('shell', 2)]);
    expect(detail.name).toBe('贝壳');
    expect(detail.colorName).toBe('浅橙');
    expect(detail.rule).toContain('已有 3 张，当前计 4 分');
    expect(detail.rule).toContain('集满 6 张得 10 分');
    expect(detail.short).toBe('3/6 张 · 4 分');
  });

  it('章鱼 5 张即满档 12 分，超出按最高档计', () => {
    const octopus = card('octopus');
    const four = getCardDetail(octopus, [octopus, ...many('octopus', 3)]);
    expect(four.short).toBe('4/5 张 · 9 分');
    const five = getCardDetail(octopus, [octopus, ...many('octopus', 4)]);
    expect(five.short).toBe('5/5 张 · 12 分');
    const six = getCardDetail(octopus, [octopus, ...many('octopus', 5)]);
    expect(six.rule).toContain('按 5 张计 12 分');
  });

  it('企鹅 1 张起计分，水手 2 张才得分', () => {
    const penguin = card('penguin');
    expect(getCardDetail(penguin, [penguin]).short).toBe('1/3 张 · 1 分');
    const sailor = card('sailor');
    expect(getCardDetail(sailor, [sailor]).short).toBe('1/2 张 · 0 分');
    expect(getCardDetail(sailor, [sailor, ...many('sailor', 1)]).short).toBe('2/2 张 · 5 分');
  });

  it('倍率卡按目标牌实况计算贡献', () => {
    const lighthouse = card('lighthouse');
    const detail = getCardDetail(lighthouse, [lighthouse, ...many('boat', 3)]);
    expect(detail.short).toBe('每张船 +1');
    expect(detail.rule).toContain('你现有船 3 张');
    expect(detail.rule).toContain('本张贡献 +3 分');
  });

  it('鲨鱼说明会带出游泳者数量', () => {
    const shark = card('shark');
    const detail = getCardDetail(shark, [shark, ...many('swimmer', 2)]);
    expect(detail.short).toBe('与游泳者成对');
    expect(detail.rule).toContain('鲨鱼 1 张');
    expect(detail.rule).toContain('游泳者 2 张');
  });

  it('美人鱼展示持有张数', () => {
    const mermaid = card('mermaid');
    const detail = getCardDetail(mermaid, [mermaid, ...many('mermaid', 1)]);
    expect(detail.short).toBe('按颜色计分 · 2 张');
    expect(detail.badge).toContain('4 张即胜');
    expect(detail.badge).toContain('不同颜色');
    expect(detail.rule).toContain('不同颜色');
    expect(detail.rule).toContain('从多到少');
  });

  it('鱼说明只从牌库顶抽牌', () => {
    const fish = card('fish', 'yellow');
    const detail = getCardDetail(fish, [fish]);
    expect(detail.rule).toContain('牌库顶抽 1 张');
    expect(detail.rule).not.toContain('弃牌堆');
  });

  it('对子牌说明包含计数', () => {
    const crab = card('crab');
    const detail = getCardDetail(crab, [crab, ...many('crab', 1)]);
    expect(detail.short).toBe('对子 +1 · 翻堆取牌');
    expect(detail.rule).toContain('共 2 张');
  });
});
