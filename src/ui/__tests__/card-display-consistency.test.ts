import { describe, expect, it } from 'vitest';
import { CARD_TYPES, type CardColor, type CardRef, type CardType } from '../../core/cards';
import { CARD_BADGES } from '../i18n/strings.zh';
import { CARD_RULES } from '../card-rules';
import { getCardDetail } from '../card-details';

function card(type: CardType): CardRef {
  return { cardId: `${type}-check`, type, color: 'deepBlue' as CardColor };
}

const DUO_EFFECTS: Partial<Record<CardType, string>> = {
  crab: '翻',
  boat: '额外回合',
  fish: '抽',
  shark: '偷',
  swimmer: '偷',
};

describe('card display consistency', () => {
  it('keeps pair score and effect wording aligned across band, badge and detail', () => {
    for (const type of CARD_TYPES) {
      const effect = DUO_EFFECTS[type];
      if (!effect) {
        continue;
      }
      const band = CARD_RULES[type].band.join(' ');
      const badge = CARD_BADGES[type];
      const detail = getCardDetail(card(type), [card(type)]);
      expect(band).toContain('对子 +1');
      expect(badge).toContain('对子 +1');
      expect(detail.rule).toContain('+1 分');
      expect(`${band}${badge}${detail.rule}`).toContain(effect);
      if (type === 'fish') {
        expect(detail.rule).not.toContain('弃牌堆');
      }
    }
  });

  it('keeps collector, mermaid and multiplier wording aligned', () => {
    for (const type of ['shell', 'octopus', 'penguin', 'sailor'] as const) {
      expect(CARD_RULES[type].band[0]).toBe('收集');
      expect(CARD_BADGES[type]).toContain('收集');
      expect(getCardDetail(card(type), [card(type)]).short).toContain('/');
    }

    expect(CARD_RULES.mermaid.band.join(' ')).toContain('颜色');
    expect(CARD_BADGES.mermaid).toContain('不同颜色');
    expect(getCardDetail(card('mermaid'), [card('mermaid')]).rule).toContain('不同颜色');

    const multipliers = {
      lighthouse: ['船', '+1'],
      shoal: ['鱼', '+1'],
      colony: ['企鹅', '+2'],
      captain: ['水手', '+3'],
    } as const;
    for (const [type, [target, per]] of Object.entries(multipliers)) {
      const band = CARD_RULES[type as keyof typeof multipliers].band.join(' ');
      expect(band).toContain(target);
      expect(band).toContain(per);
      expect(CARD_BADGES[type as keyof typeof multipliers]).toContain(target);
      expect(CARD_BADGES[type as keyof typeof multipliers]).toContain(per);
      expect(getCardDetail(card(type as keyof typeof multipliers), []).short).toContain(target);
    }
  });
});
