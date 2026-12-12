import type { Action, PrivateState, PublicState } from '../core/types';
import { isRoomAccess, type RoomAccess } from './room-access';

export type OnlineType =
  | 'hello'
  | 'welcome'
  | 'room'
  | 'start'
  | 'view'
  | 'view-chunk'
  | 'action'
  | 'ack'
  | 'sync'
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

export const ONLINE_EVENT_LOG_LIMIT = 10;
export const ONLINE_VIEW_MAX_BYTES = 3500;
export const ONLINE_CHUNK_BYTES = 2200;

export interface OnlineViewPayload {
  kind: 'view';
  publicState: PublicState;
  privateState: PrivateState;
  rev?: number;
  epoch?: string;
  turnId?: number;
  mode?: 'update' | 'snapshot';
}

export interface OnlineViewChunkPayload {
  kind: 'view-chunk';
  viewId: string;
  index: number;
  total: number;
  chunk: string;
  rev?: number;
  epoch?: string;
  turnId?: number;
  mode?: 'update' | 'snapshot';
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index] as number);
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function splitOnlineView(
  payload: OnlineViewPayload,
): OnlineViewChunkPayload[] | null {
  const bytes = textEncoder.encode(JSON.stringify(payload));
  if (bytes.byteLength <= ONLINE_VIEW_MAX_BYTES) {
    return null;
  }
  const viewId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const total = Math.ceil(bytes.byteLength / ONLINE_CHUNK_BYTES);
  const chunks: OnlineViewChunkPayload[] = [];
  for (let index = 0; index < total; index += 1) {
    chunks.push({
      kind: 'view-chunk',
      viewId,
      index,
      total,
      chunk: bytesToBase64(
        bytes.subarray(index * ONLINE_CHUNK_BYTES, (index + 1) * ONLINE_CHUNK_BYTES),
      ),
      rev: payload.rev,
      epoch: payload.epoch,
      turnId: payload.turnId,
      mode: payload.mode,
    });
  }
  return chunks;
}

export function joinOnlineViewChunks(
  chunks: readonly OnlineViewChunkPayload[],
): OnlineViewPayload | null {
  if (chunks.length === 0) {
    return null;
  }
  const total = chunks[0]?.total ?? 0;
  if (total < 1 || total > 20 || chunks.length !== total) {
    return null;
  }
  const viewId = chunks[0]?.viewId;
  const indexed = new Map<number, string>();
  for (const chunk of chunks) {
    if (
      chunk.viewId !== viewId ||
      chunk.total !== total ||
      !Number.isInteger(chunk.index) ||
      chunk.index < 0 ||
      chunk.index >= total ||
      typeof chunk.chunk !== 'string'
    ) {
      return null;
    }
    indexed.set(chunk.index, chunk.chunk);
  }
  if (indexed.size !== total) {
    return null;
  }
  const parts: Uint8Array[] = [];
  for (let index = 0; index < total; index += 1) {
    const part = indexed.get(index);
    if (part === undefined) {
      return null;
    }
    try {
      parts.push(base64ToBytes(part));
    } catch (error) {
      return null;
    }
  }
  const size = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  try {
    const payload = JSON.parse(textDecoder.decode(bytes)) as OnlineViewPayload;
    if (!payload || payload.kind !== 'view') {
      return null;
    }
    const first = chunks[0];
    return {
      ...payload,
      rev: payload.rev ?? first?.rev,
      epoch: payload.epoch ?? first?.epoch,
      turnId: payload.turnId ?? first?.turnId,
      mode: payload.mode ?? first?.mode,
    };
  } catch (error) {
    return null;
  }
}

export interface OnlineActionPayload {
  kind: 'action';
  action: Action;
  actionId?: string;
  turnId?: number;
}

export interface OnlineAckPayload {
  kind: 'ack';
  actionId: string;
  ok: boolean;
  error?: string;
  rev?: number;
  epoch?: string;
  turnId?: number;
}

export type OnlineRelay = OnlineViewPayload | OnlineActionPayload;

export function makeOnlineViewPayload(
  publicState: PublicState,
  privateState: PrivateState,
  meta?: {
    rev?: number;
    epoch?: string;
    turnId?: number;
    mode?: 'update' | 'snapshot';
  },
): OnlineViewPayload {
  const eventLog =
    publicState.eventLog.length > ONLINE_EVENT_LOG_LIMIT
      ? publicState.eventLog.slice(-ONLINE_EVENT_LOG_LIMIT)
      : publicState.eventLog;
  return {
    kind: 'view',
    publicState:
      eventLog === publicState.eventLog
        ? publicState
        : { ...publicState, eventLog },
    privateState,
    rev: meta?.rev,
    epoch: meta?.epoch,
    turnId: meta?.turnId,
    mode: meta?.mode,
  };
}

export function makeRoomCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

/** 座位私信频道：只有该玩家订阅，座位视图/ACK 不再广播给全房。 */
export function onlineGuestChannel(roomChannel: string, clientId: string): string {
  return `${roomChannel}-g-${clientId}`;
}

/** 新客户端走私信；旧客户端未声明 direct 时回退房间频道，保证混版本联机。 */
export function onlineGuestDeliveryChannel(
  roomChannel: string,
  clientId: string,
  direct: boolean,
): string {
  return direct ? onlineGuestChannel(roomChannel, clientId) : roomChannel;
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
  'view-chunk',
  'action',
  'ack',
  'sync',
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
export const LOBBY_CHANNEL = 'seasp-lobby';
export const LOBBY_TTL_MS = 30_000;
export const LOBBY_HEARTBEAT_MS = 10_000;

export interface OnlineLobbyRoom {
  kind: 'room';
  roomId: string;
  hostName: string;
  players: number;
  capacity: number;
  started: boolean;
  access: RoomAccess;
  ts: number;
}

export interface OnlineLobbyClosed {
  kind: 'closed';
  roomId: string;
  ts: number;
}

export type OnlineLobbyMessage = OnlineLobbyRoom | OnlineLobbyClosed;

export function isOnlineLobbyMessage(value: unknown): value is OnlineLobbyMessage {
  if (typeof value !== 'object' || value === null || !('kind' in value)) {
    return false;
  }
  const message = value as {
    kind?: unknown;
    roomId?: unknown;
    hostName?: unknown;
    players?: unknown;
    capacity?: unknown;
    started?: unknown;
    access?: unknown;
    ts?: unknown;
  };
  if (typeof message.roomId !== 'string' || message.roomId.length !== 6) {
    return false;
  }
  if (message.kind === 'closed') {
    return typeof message.ts === 'number';
  }
  return (
    message.kind === 'room' &&
    typeof message.hostName === 'string' &&
    message.hostName.length > 0 &&
    typeof message.players === 'number' &&
    Number.isInteger(message.players) &&
    typeof message.capacity === 'number' &&
    Number.isInteger(message.capacity) &&
    message.players >= 0 &&
    message.players <= message.capacity &&
    typeof message.started === 'boolean' &&
    (message.access === undefined || isRoomAccess(message.access)) &&
    typeof message.ts === 'number'
  );
}
