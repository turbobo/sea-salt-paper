import type { Action } from './types';

const ACTION_KINDS = new Set([
  'draw-deck',
  'take-discard',
  'choose-keep',
  'play-duo',
  'play-trio',
  'crab-open',
  'crab-pick',
  'lobster-pick',
  'pepper-keep',
  'coral-shell',
  'rodeo-swap',
  'rodeo-steal',
  'angelfish-take',
  'steal-preview',
  'steal-ready',
  'steal-pick',
  'steal-confirm',
  'steal-emote',
  'declare',
  'end-turn',
  'next-round',
  'send-emoji',
  'ready',
  'confirm-starter',
]);

function isPile(value: unknown): value is 0 | 1 {
  return value === 0 || value === 1;
}

/**
 * 网络与快照边界的运行时动作校验；TypeScript 类型在运行时会被擦除。
 */
export function isValidAction(value: unknown): value is Action {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const action = value as Record<string, unknown>;
  if (typeof action.kind !== 'string' || !ACTION_KINDS.has(action.kind)) {
    return false;
  }
  switch (action.kind) {
    case 'take-discard':
    case 'crab-open':
      return isPile(action.pile);
    case 'choose-keep':
      return typeof action.cardId === 'string' && isPile(action.pile);
    case 'crab-pick':
    case 'lobster-pick':
    case 'coral-shell':
      return typeof action.cardId === 'string';
    case 'rodeo-swap':
      return typeof action.cardId === 'string' && typeof action.targetCardId === 'string';
    case 'rodeo-steal':
      return Number.isInteger(action.groupIndex) && (action.groupIndex as number) >= 0;
    case 'angelfish-take':
      return isPile(action.pile);
    case 'steal-preview':
    case 'steal-ready':
      return (
        Number.isInteger(action.seat) &&
        Array.isArray(action.order) &&
        action.order.every((value) => Number.isInteger(value))
      );
    case 'steal-pick':
    case 'steal-confirm':
      return Number.isInteger(action.seat) && Number.isInteger(action.slot) && (action.slot as number) >= 0;
    case 'steal-emote':
      return (
        Number.isInteger(action.seat) &&
        typeof action.emoji === 'string' &&
        action.emoji.length > 0 &&
        action.emoji.length <= 8
      );
    case 'play-trio':
      return (
        Array.isArray(action.cardIds) &&
        action.cardIds.length === 3 &&
        action.cardIds.every((cardId) => typeof cardId === 'string')
      );
    case 'pepper-keep':
      return typeof action.eventId === 'string';
    case 'play-duo':
      return (
        Array.isArray(action.cardIds) &&
        action.cardIds.length === 2 &&
        action.cardIds.every((cardId) => typeof cardId === 'string') &&
        (action.targetSeat === undefined || typeof action.targetSeat === 'number')
      );
    case 'declare':
      return action.mode === 'stop' || action.mode === 'last-chance';
    case 'send-emoji':
      return typeof action.emoji === 'string' && action.emoji.length > 0 && action.emoji.length <= 8;
    case 'ready':
      return Number.isInteger(action.seat) && (action.seat as number) >= 0;
    case 'next-round':
      return action.force === undefined || typeof action.force === 'boolean';
    default:
      return true;
  }
}
