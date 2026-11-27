import type { CardRef } from '../core/cards';
import type { LastEffect } from '../core/types';

export interface Point {
  x: number;
  y: number;
}

export function shouldAnimateObserverSteal(
  effect: LastEffect | null,
  viewSeat: number,
): boolean {
  if (!effect || effect.type !== 'steal' || effect.fromSeat === undefined) {
    return false;
  }
  return effect.seat !== viewSeat;
}

export const FLIGHT_MIN_MS = 240;
export const FLIGHT_MAX_MS = 440;
const FLIGHT_ARC_MIN = 12;
const FLIGHT_ARC_MAX = 46;

export function flightDurationMs(distance: number, scale = 1): number {
  const band = distance < 120 ? FLIGHT_MIN_MS : distance < 300 ? 300 : distance < 450 ? 360 : FLIGHT_MAX_MS;
  return Math.round(band * scale);
}

export function flightArc(distance: number): number {
  return Math.round(Math.min(FLIGHT_ARC_MAX, Math.max(FLIGHT_ARC_MIN, distance * 0.18)));
}

export function findNewPair(
  table: readonly CardRef[],
  previousIds: ReadonlySet<string>,
): [CardRef, CardRef] | null {
  const added = table.filter((card) => !previousIds.has(card.cardId));
  return added.length === 2 ? [added[0] as CardRef, added[1] as CardRef] : null;
}

export function flightPlatformScale(): number {
  if (typeof window === 'undefined') {
    return 1;
  }
  try {
    if (window.matchMedia('(orientation: landscape) and (max-height: 560px)').matches) {
      return 0.85;
    }
    if (window.matchMedia('(max-width: 900px)').matches) {
      return 0.9;
    }
  } catch (error) {
    return 1;
  }
  return 1;
}

export interface FlightPlan {
  durationMs: number;
  arc: number;
}

export function planFlight(from: Point, to: Point, scale = flightPlatformScale()): FlightPlan {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  return { durationMs: flightDurationMs(distance, scale), arc: -flightArc(distance) };
}

export interface FlightGeometry {
  from: Point;
  to: Point;
  width: number;
  height: number;
  arc?: number;
  midScale?: number;
  rotation?: number;
}

export function buildFlightFrames({
  from,
  to,
  width,
  height,
  arc,
  midScale = 1.06,
  rotation = 10,
}: FlightGeometry): Keyframe[] {
  const startX = Math.round(from.x - width / 2);
  const startY = Math.round(from.y - height / 2);
  const endX = Math.round(to.x - width / 2);
  const endY = Math.round(to.y - height / 2);
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const resolvedArc = arc ?? -flightArc(distance);
  const midX = Math.round((startX + endX) / 2);
  const midY = Math.round((startY + endY) / 2 + resolvedArc);
  const endBase = `translate(${endX}px, ${endY}px) rotate(0deg)`;
  return [
    { transform: `translate(${startX}px, ${startY}px) rotate(0deg) scale(1)`, offset: 0 },
    {
      transform: `translate(${midX}px, ${midY}px) rotate(${rotation}deg) scale(${midScale})`,
      offset: 0.55,
    },
    { transform: `${endBase} scale(1.045)`, offset: 0.9 },
    { transform: `${endBase} scale(1)`, offset: 1 },
  ];
}

export function countUpValue(from: number, to: number, progress: number): number {
  const clamped = Math.max(0, Math.min(1, progress));
  return Math.round(from + (to - from) * clamped);
}

export function formatScoreDelta(delta: number): string | null {
  if (!Number.isFinite(delta)) {
    return null;
  }
  const rounded = Math.round(delta);
  if (rounded === 0) {
    return null;
  }
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (error) {
    return false;
  }
}