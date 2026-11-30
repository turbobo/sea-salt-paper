import type { CardRef } from '../core/cards';
import type { GameRules } from '../core/cards';
import type { DuoKind, PublicPlayer } from '../core/types';
import { getPairStealTargets, getStealTargets } from './shark-targets';

const SAME_TYPE_DUOS = ['crab', 'boat', 'fish'] as const;

export interface DuoHint {
  kind: DuoKind;
  cards: [CardRef, CardRef];
}

export function isMixedDuo(kind: DuoKind): boolean {
  return (
    kind === 'shark-swimmer' ||
    kind === 'jellyfish-swimmer' ||
    kind === 'lobster-crab'
  );
}

export function duoShortName(kind: DuoKind): string {
  switch (kind) {
    case 'crab':
      return '螃蟹 ×2';
    case 'boat':
      return '船 ×2';
    case 'fish':
      return '鱼 ×2';
    case 'shark-swimmer':
      return '鲨+泳者';
    case 'jellyfish-swimmer':
      return '水母+泳者';
    case 'lobster-crab':
      return '龙虾+螃蟹';
    case 'swimmer-pair':
      return '泳者 ×2';
    case 'shark-pair':
      return '鲨鱼 ×2';
    case 'starfish-trio':
      return '三人组';
    default:
      return '';
  }
}

export function duoEffectText(
  kind: DuoKind,
  stealMode: GameRules['stealMode'] = 'random',
): string {
  switch (kind) {
    case 'crab':
      return '翻弃牌堆取 1 张';
    case 'boat':
      return '获得一个额外回合';
    case 'fish':
      return '从牌库顶抽 1 张';
    case 'shark-swimmer':
      return stealMode === 'random' || !stealMode ? '从对手手中偷 1 张' : '进入偷牌仪式';
    case 'jellyfish-swimmer':
      return '对手下回合只能抽 1 张';
    case 'lobster-crab':
      return '从牌库顶 5 张选 1 张';
    case 'swimmer-pair':
      return '查看并交换对手 1 张手牌';
    case 'shark-pair':
      return '夺取对手桌面一组对子';
    case 'starfish-trio':
      return '三人组 +2，取消对子效果';
    default:
      return '';
  }
}

export function duoTargetNotice(
  kind: DuoKind,
  players: readonly PublicPlayer[],
  selfSeat: number,
): string | null {
  if (
    (kind === 'shark-swimmer' || kind === 'swimmer-pair') &&
    getStealTargets(players, selfSeat).length === 0
  ) {
    return kind === 'shark-swimmer'
      ? '暂无可偷目标，效果跳过'
      : '暂无可交换对手，效果跳过';
  }
  if (kind === 'shark-pair' && getPairStealTargets(players, selfSeat).length === 0) {
    return '暂无可夺取对子，效果跳过';
  }
  return null;
}

export function findDuo(
  cards: readonly CardRef[],
  rules?: GameRules,
  extra?: { waterRodeo?: boolean },
): DuoHint | null {
  for (const type of SAME_TYPE_DUOS) {
    const matches = cards.filter((card) => card.type === type);
    if (matches.length >= 2 && matches[0] && matches[1]) {
      return { kind: type, cards: [matches[0], matches[1]] };
    }
  }
  const shark = cards.find((card) => card.type === 'shark');
  const swimmer = cards.find((card) => card.type === 'swimmer');
  if (shark && swimmer) {
    return { kind: 'shark-swimmer', cards: [shark, swimmer] };
  }
  if (extra?.waterRodeo) {
    const sharks = cards.filter((card) => card.type === 'shark');
    if (sharks.length >= 2 && sharks[0] && sharks[1]) {
      return { kind: 'shark-pair', cards: [sharks[0], sharks[1]] };
    }
    const swimmers = cards.filter((card) => card.type === 'swimmer');
    if (swimmers.length >= 2 && swimmers[0] && swimmers[1]) {
      return { kind: 'swimmer-pair', cards: [swimmers[0], swimmers[1]] };
    }
  }
  if (rules?.extraSalt) {
    const lobster = cards.find((card) => card.type === 'lobster');
    const crab = cards.find((card) => card.type === 'crab');
    if (lobster && crab) {
      return { kind: 'lobster-crab', cards: [lobster, crab] };
    }
    const jellyfish = cards.find((card) => card.type === 'jellyfish');
    if (jellyfish && swimmer) {
      return { kind: 'jellyfish-swimmer', cards: [jellyfish, swimmer] };
    }
  }
  return null;
}

export function duoPartners(
  card: CardRef,
  cards: readonly CardRef[],
  rules?: GameRules,
  extra?: { waterRodeo?: boolean },
): CardRef[] {
  if (card.type === 'crab' || card.type === 'boat' || card.type === 'fish') {
    const same = cards.filter(
      (other) => other.cardId !== card.cardId && other.type === card.type,
    );
    if (rules?.extraSalt && card.type === 'crab') {
      return [
        ...same,
        ...cards.filter((other) => other.type === 'lobster'),
      ];
    }
    return same;
  }
  if (card.type === 'shark') {
    const result = cards.filter((other) => other.type === 'swimmer');
    if (extra?.waterRodeo) {
      result.push(
        ...cards.filter(
          (other) => other.cardId !== card.cardId && other.type === 'shark',
        ),
      );
    }
    return result;
  }
  if (card.type === 'swimmer') {
    const result = cards.filter((other) => other.type === 'shark');
    if (rules?.extraSalt) {
      result.push(...cards.filter((other) => other.type === 'jellyfish'));
    }
    if (extra?.waterRodeo) {
      result.push(
        ...cards.filter(
          (other) => other.cardId !== card.cardId && other.type === 'swimmer',
        ),
      );
    }
    return result;
  }
  if (card.type === 'lobster' && rules?.extraSalt) {
    return cards.filter((other) => other.type === 'crab');
  }
  if (card.type === 'jellyfish' && rules?.extraSalt) {
    return cards.filter((other) => other.type === 'swimmer');
  }
  return [];
}