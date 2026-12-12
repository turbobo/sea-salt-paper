import { isValidAction } from '../core/action-validation';
import type { RoomSummary } from './room-summary';
import type { Action, PrivateState, PublicState } from '../core/types';

export interface LanPlayer {
  clientId: string;
  name: string;
  seat: number | null;
  connected: boolean;
}

export type ClientMessage =
  | { type: 'create'; name: string }
  | { type: 'join'; code: string; name: string }
  | { type: 'resume-host'; code: string; token: string; name: string }
  | { type: 'resume-guest'; code: string; token: string; name: string }
  | { type: 'start' }
  | { type: 'relay'; to?: string; data: unknown }
  | { type: 'list-rooms' }
  | { type: 'leave' };

export type ServerMessage =
  | { type: 'lan-info'; urls: string[] }
  | { type: 'created'; code: string; clientId: string; token: string; name: string }
  | {
      type: 'joined';
      code: string;
      clientId: string;
      hostId: string;
      token: string;
      players: LanPlayer[];
    }
  | {
      type: 'resumed';
      code: string;
      clientId: string;
      hostId: string;
      token: string;
      players: LanPlayer[];
      started: boolean;
    }
  | {
      type: 'resumed-guest';
      code: string;
      clientId: string;
      hostId: string;
      token: string;
      seat: number | null;
      players: LanPlayer[];
      started: boolean;
    }
  | { type: 'room-info'; players: LanPlayer[]; started: boolean }
  | { type: 'started'; players: LanPlayer[] }
  | { type: 'host-status'; connected: boolean; hostId: string; players: LanPlayer[] }
  | { type: 'relay'; from: string; data: unknown }
  | { type: 'room-list'; rooms: RoomSummary[] }
  | { type: 'error'; message: string }
  | { type: 'host-left' };

export type GameRelay =
  | {
      kind: 'view';
      publicState: PublicState;
      privateState: PrivateState;
      rev?: number;
      epoch?: string;
      turnId?: number;
    }
  | { kind: 'action'; action: Action }
  | { kind: 'error'; message: string };

export function isGameRelay(data: unknown): data is GameRelay {
  if (typeof data !== 'object' || data === null || !('kind' in data)) {
    return false;
  }
  const relay = data as {
    kind: unknown;
    action?: unknown;
    publicState?: unknown;
    privateState?: unknown;
    message?: unknown;
  };
  if (relay.kind === 'action') {
    return isValidAction(relay.action);
  }
  if (relay.kind === 'view') {
    return (
      typeof relay.publicState === 'object' &&
      relay.publicState !== null &&
      typeof relay.privateState === 'object' &&
      relay.privateState !== null
    );
  }
  return relay.kind === 'error' && typeof relay.message === 'string';
}
