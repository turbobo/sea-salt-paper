export const PRESENCE_PING_MS = 8000;
export const PRESENCE_TIMEOUT_MS = 25_000;

export function isPresenceOnline(lastSeen: number, now = Date.now()): boolean {
  return now - lastSeen <= PRESENCE_TIMEOUT_MS;
}
