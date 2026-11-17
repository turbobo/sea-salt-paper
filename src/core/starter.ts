import type { CardColor } from './cards';
import { createRng, pickIndex } from './rng';

/** 开局抽签的座位代表色（避开易混三色 yellow/lightOrange/pink）。 */
export const STARTER_COLORS: CardColor[] = ['deepBlue', 'pink', 'orange', 'green'];

export function getStarterColor(seat: number): CardColor {
  return STARTER_COLORS[seat % STARTER_COLORS.length] ?? 'deepBlue';
}

export function rollStarterSeat(playerCount: number, seed: number): number {
  return pickIndex(playerCount, createRng(seed).rng);
}
