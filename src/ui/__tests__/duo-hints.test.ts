import { describe, expect, it } from 'vitest';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import type { PublicPlayer } from '../../core/types';
import {
  duoEffectText,
  duoPartners,
  duoShortName,
  duoTargetNotice,
  findDuo,
  isMixedDuo,
} from '../duo-hints';

let serial = 0;

function card(type: CardType, color: CardColor = 'white'): CardRef {
  serial += 1;
  return { cardId: `${type}-${serial}`, type, color };
}

function publicPlayer(
  overrides: Partial<PublicPlayer> & Pick<PublicPlayer, 'seat'>,
): PublicPlayer {
  return {
    name: `P${overrides.seat}`,
    handCount: 2,
    table: [],
    revealedHand: null,
    score: 0,
    connected: true,
    protected: false,
    ...overrides,
  };
}

describe('duo hints', () => {
  it('finds a same-type duo and a shark-swimmer duo', () => {
    const crabA = card('crab');
    const crabB = card('crab');
    const found = findDuo([card('shell'), crabA, crabB]);
    expect(found?.kind).toBe('crab');
    expect(found?.cards.map((item) => item.cardId)).toEqual([crabA.cardId, crabB.cardId]);

    const shark = card('shark');
    const swimmer = card('swimmer');
    const mixed = findDuo([shark, swimmer]);
    expect(mixed?.kind).toBe('shark-swimmer');
    expect(mixed?.cards.map((item) => item.cardId)).toEqual([shark.cardId, swimmer.cardId]);
  });

  it('returns partners for matching types only', () => {
    const shark = card('shark');
    const swimmerA = card('swimmer');
    const swimmerB = card('swimmer');
    expect(duoPartners(shark, [shark, swimmerA, swimmerB]).map((item) => item.cardId)).toEqual([
      swimmerA.cardId,
      swimmerB.cardId,
    ]);
    expect(duoPartners(card('shell'), [card('shell')])).toEqual([]);
  });

  it('returns null when nothing can pair', () => {
    expect(findDuo([card('shell'), card('octopus'), card('shark')])).toBeNull();
    expect(findDuo([])).toBeNull();
  });
});

describe('isMixedDuo', () => {
  it('distinguishes mixed and same-type pairs', () => {
    expect(isMixedDuo('shark-swimmer')).toBe(true);
    expect(isMixedDuo('jellyfish-swimmer')).toBe(true);
    expect(isMixedDuo('lobster-crab')).toBe(true);
    expect(isMixedDuo('crab')).toBe(false);
    expect(isMixedDuo('boat')).toBe(false);
    expect(isMixedDuo('fish')).toBe(false);
    expect(isMixedDuo('shark-pair')).toBe(false);
    expect(isMixedDuo('swimmer-pair')).toBe(false);
  });
});

describe('duo effect copy', () => {
  it('keeps mixed-pair names short for the status line', () => {
    expect(duoShortName('shark-swimmer')).toBe('鲨+泳者');
    expect(duoShortName('jellyfish-swimmer')).toBe('水母+泳者');
    expect(duoShortName('lobster-crab')).toBe('龙虾+螃蟹');
    expect(duoShortName('crab')).toBe('螃蟹 ×2');
  });

  it('describes jellyfish, lobster and shark effects before playing', () => {
    expect(duoEffectText('jellyfish-swimmer')).toBe('对手下回合只能抽 1 张');
    expect(duoEffectText('lobster-crab')).toBe('从牌库顶 5 张选 1 张');
    expect(duoEffectText('shark-swimmer', 'random')).toBe('从对手手中偷 1 张');
    expect(duoEffectText('shark-swimmer', 'veil')).toBe('进入偷牌仪式');
  });

  it('warns when a target-required duo has no eligible opponent', () => {
    const players = [
      publicPlayer({ seat: 0 }),
      publicPlayer({ seat: 1, protected: true }),
      publicPlayer({ seat: 2, handCount: 0 }),
      publicPlayer({ seat: 3, coralShells: 1 }),
    ];
    expect(duoTargetNotice('shark-swimmer', players, 0)).toBe(
      '暂无可偷目标，效果跳过',
    );
    expect(duoTargetNotice('swimmer-pair', players, 0)).toBe(
      '暂无可交换对手，效果跳过',
    );
    expect(duoTargetNotice('jellyfish-swimmer', players, 0)).toBeNull();
    expect(duoTargetNotice('lobster-crab', players, 0)).toBeNull();
  });

  it('keeps target-required duos ready when an opponent is eligible', () => {
    const players = [publicPlayer({ seat: 0 }), publicPlayer({ seat: 1 })];
    expect(duoTargetNotice('shark-swimmer', players, 0)).toBeNull();
    expect(duoTargetNotice('swimmer-pair', players, 0)).toBeNull();
  });

  it('warns when Shark ×2 has no capturable table pair', () => {
    const withoutPair = [publicPlayer({ seat: 0 }), publicPlayer({ seat: 1 })];
    expect(duoTargetNotice('shark-pair', withoutPair, 0)).toBe(
      '暂无可夺取对子，效果跳过',
    );

    const withPair = [
      publicPlayer({ seat: 0 }),
      publicPlayer({ seat: 1, table: [card('crab'), card('crab')] }),
    ];
    expect(duoTargetNotice('shark-pair', withPair, 0)).toBeNull();
  });
});
