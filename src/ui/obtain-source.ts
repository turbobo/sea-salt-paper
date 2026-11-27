import type { CardRef } from '../core/cards';
import type { LastEffect, Phase, PublicPlayer } from '../core/types';

export function findObtainedCard(
  previousIds: ReadonlySet<string>,
  nextCards: readonly CardRef[],
): CardRef | null {
  if (nextCards.length !== previousIds.size + 1) {
    return null;
  }
  const fresh = nextCards.filter((card) => !previousIds.has(card.cardId));
  return fresh.length === 1 ? (fresh[0] ?? null) : null;
}

export function resolveObtainedTag(
  card: CardRef,
  lastEffect: LastEffect | null,
  previousPhase: Phase,
  players: readonly PublicPlayer[],
): string {
  if (lastEffect && lastEffect.card.cardId === card.cardId) {
    if (lastEffect.type === 'fish-draw' || lastEffect.type === 'dolphin-draw') {
      return '入手 · 从牌库抽到';
    }
    if (lastEffect.type === 'crab-take') {
      return '入手 · 翻堆取到';
    }
    if (lastEffect.type === 'lobster-take') {
      return '入手 · 牌库顶 5 选 1';
    }
    const from = players.find((player) => player.seat === lastEffect.fromSeat)?.name ?? '对手';
    if (lastEffect.type === 'rodeo-swap') {
      return `交换 · 从${from}手中`;
    }
    return `偷到 · 从${from}手中`;
  }
  if (previousPhase === 'turn-choice') {
    return '入手 · 从牌库抽到';
  }
  if (previousPhase === 'turn-draw') {
    return '入手 · 从弃牌堆拿到';
  }
  return '入手';
}