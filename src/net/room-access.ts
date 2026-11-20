export type RoomAccess = 'public' | 'password' | 'private';

export const ROOM_PASSWORD_MIN_LENGTH = 4;
export const ROOM_PASSWORD_MAX_LENGTH = 6;

export function isRoomAccess(value: unknown): value is RoomAccess {
  return value === 'public' || value === 'password' || value === 'private';
}

export function sanitizeRoomPassword(value: string): string {
  return value.replace(/\D/g, '').slice(0, ROOM_PASSWORD_MAX_LENGTH);
}

export function isValidRoomPassword(value: string): boolean {
  return sanitizeRoomPassword(value).length >= ROOM_PASSWORD_MIN_LENGTH;
}

export function hashRoomPassword(roomId: string, password: string): string {
  // 非加密散列：GoEasy AppKey 本身公开，密码房只做朋友间防误入，不是强鉴权。
  let left = 0x811c9dc5;
  let right = 0x9e3779b9;
  const input = `${roomId}:${sanitizeRoomPassword(password)}`;
  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index);
    left = Math.imul(left ^ code, 0x01000193) >>> 0;
    right = Math.imul(right ^ code, 0x85ebca6b) >>> 0;
  }
  right = Math.imul(right ^ left, 0xc2b2ae35) >>> 0;
  return `${left.toString(36).padStart(7, '0')}${right.toString(36).padStart(7, '0')}`;
}

export function channelKeyForAccess(
  roomId: string,
  access: RoomAccess,
  password: string,
): string | undefined {
  return access === 'password' ? hashRoomPassword(roomId, password) : undefined;
}

export function roomChannelName(
  roomId: string,
  channelKey?: string | null,
): string {
  return channelKey ? `seasp-room-${roomId}-${channelKey}` : `seasp-room-${roomId}`;
}