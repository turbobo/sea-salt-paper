import type { LastEffect, PublicPlayer } from '../core/types';
import { CARD_NAMES, COLOR_NAMES } from './i18n/strings.zh';

export function formatPrivateEffect(
  effect: LastEffect,
  viewSeat: number,
  players: readonly PublicPlayer[],
): string {
  const name = CARD_NAMES[effect.card.type];
  const color = COLOR_NAMES[effect.card.color];
  const card = `「${name}（${color}）」`;
  if (effect.type === 'fish-draw') {
    return `从牌库抽到${card}，已加入手牌。`;
  }
  if (effect.type === 'crab-take') {
    return `从弃牌堆拿到${card}，已加入手牌。`;
  }
  const thief = players.find((player) => player.seat === effect.seat)?.name ?? '对手';
  const victim = players.find((player) => player.seat === effect.fromSeat)?.name ?? '对手';
  if (effect.seat === viewSeat) {
    return `从${victim}手中偷到${card}，已加入手牌。`;
  }
  return `${card}被${thief}偷走了。`;
}