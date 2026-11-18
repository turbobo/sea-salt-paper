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
  arc = -46,
  midScale = 1.06,
  rotation = 10,
}: FlightGeometry): Keyframe[] {
  const startX = Math.round(from.x - width / 2);
  const startY = Math.round(from.y - height / 2);
  const endX = Math.round(to.x - width / 2);
  const endY = Math.round(to.y - height / 2);
  const midX = Math.round((startX + endX) / 2);
  const midY = Math.round((startY + endY) / 2 + arc);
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