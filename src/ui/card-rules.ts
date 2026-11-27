import type { CardType } from '../core/cards';

export type RuleTone = 'seal' | 'gold' | 'sea' | 'pink';

export interface CardRule {
  tag: string;
  tone: RuleTone;
  band: readonly [string, string];
}

export const CARD_RULES: Record<CardType, CardRule> = {
  crab: { tag: '对', tone: 'seal', band: ['对子 +1', '翻堆取牌'] },
  boat: { tag: '对', tone: 'seal', band: ['对子 +1', '额外回合'] },
  fish: { tag: '对', tone: 'seal', band: ['对子 +1', '抽 1 张'] },
  shark: { tag: '对', tone: 'seal', band: ['对子 +1', '偷 1 张'] },
  swimmer: { tag: '对', tone: 'seal', band: ['对子 +1', '偷 1 张'] },
  shell: { tag: '集', tone: 'gold', band: ['收集', '0·2·4·6·8·10'] },
  octopus: { tag: '集', tone: 'gold', band: ['收集', '0·3·6·9·12'] },
  penguin: { tag: '集', tone: 'gold', band: ['收集', '1·3·5'] },
  sailor: { tag: '集', tone: 'gold', band: ['收集', '0·5'] },
  mermaid: { tag: '色', tone: 'pink', band: ['颜色计分', '集齐即胜'] },
  lighthouse: { tag: '倍', tone: 'sea', band: ['每张船', '+1'] },
  shoal: { tag: '倍', tone: 'sea', band: ['每张鱼', '+1'] },
  colony: { tag: '倍', tone: 'sea', band: ['每张企鹅', '+2'] },
  captain: { tag: '倍', tone: 'sea', band: ['每张水手', '+3'] },
  jellyfish: { tag: '对', tone: 'seal', band: ['与游泳者成对', '对手下回合受限'] },
  lobster: { tag: '对', tone: 'seal', band: ['与螃蟹成对', '顶 5 选 1'] },
  castOfCrabs: { tag: '倍', tone: 'sea', band: ['每张螃蟹', '+1'] },
  starfish: { tag: '三', tone: 'gold', band: ['三人组 +2', '取消对子效果'] },
  seahorse: { tag: '集', tone: 'gold', band: ['收集替身', '需已有收集'] },
};