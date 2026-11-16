export const ROOM_CODE_LENGTH = 6;

export function canCreateRoom(name: string): boolean {
  return name.trim().length > 0;
}

export function canJoinRoom(name: string, code: string): boolean {
  return canCreateRoom(name) && code.trim().length === ROOM_CODE_LENGTH;
}
