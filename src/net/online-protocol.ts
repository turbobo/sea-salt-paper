import type { Action, PrivateState, PublicState } from '../core/types';

export type OnlineType =
  | 'hello'
  | 'welcome'
  | 'room'
  | 'start'
  | 'view'
  | 'action'
  | 'reject'
  | 'leave'
  | 'host-left'
  | 'ping'
  | 'pong';

export interface OnlinePlayer {
  clientId: string;
  name: string;
  seat: number;
}

export interface OnlineEnvelope {
  v: 1;
  id: string;
  roomId: string;
  from: string;
  to?: string;
  ts: number;
  type: OnlineType;
  payload: unknown;
}

export interface OnlineViewPayload {
  kind: 'view';
  publicState: PublicState;
  privateState: PrivateState;
}

export interface OnlineActionPayload {
  kind: 'action';
  action: Action;
}

export type OnlineRelay = OnlineViewPayload | OnlineActionPayload;

export function makeRoomCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function nextSeat(players: OnlinePlayer[]): number {
  for (let seat = 0; seat < 4; seat += 1) {
    if (!players.some((player) => player.seat === seat)) {
      return seat;
    }
  }
  return -1;
}

export function shouldHandle(message: OnlineEnvelope, clientId: string): boolean {
  if (message.from === clientId) {
    return false;
  }
  if (message.to && message.to !== clientId) {
    return false;
  }
  return true;
}

const ONLINE_TYPES = new Set<string>([
  'hello',
  'welcome',
  'room',
  'start',
  'view',
  'action',
  'reject',
  'leave',
  'host-left',
  'ping',
  'pong',
]);

export function isOnlineEnvelope(value: unknown): value is OnlineEnvelope {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const message = value as Partial<OnlineEnvelope>;
  return (
    message.v === 1 &&
    typeof message.id === 'string' &&
    typeof message.roomId === 'string' &&
    typeof message.from === 'string' &&
    typeof message.type === 'string' &&
    ONLINE_TYPES.has(message.type) &&
    typeof message.ts === 'number' &&
    (message.to === undefined || typeof message.to === 'string')
  );
}

export function createEnvelope(
  roomId: string,
  from: string,
  type: OnlineType,
  payload: unknown,
  to?: string,
): OnlineEnvelope {
  return {
    v: 1,
    id: `${from}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    roomId,
    from,
    to,
    ts: Date.now(),
    type,
    payload,
  };
}