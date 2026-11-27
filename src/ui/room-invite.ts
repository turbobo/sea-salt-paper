import type { RoomAccess } from '../net/room-access';
import type { OnlineProvider } from '../net/online-transport';

export type InviteRoute = 'online' | 'lan';

export function buildRoomInviteUrl(
  base: string,
  route: InviteRoute,
  code: string,
  options: {
    access?: RoomAccess;
    autoJoin?: boolean;
    provider?: OnlineProvider;
    host?: string;
  } = {},
): string {
  const fallback =
    typeof window !== 'undefined' ? window.location.href : 'http://localhost/';
  let url: URL;
  try {
    url = new URL(base || fallback);
  } catch (error) {
    url = new URL(fallback);
  }
  const params = new URLSearchParams();
  params.set('code', code);
  if (options.autoJoin) {
    params.set('join', '1');
  }
  if (options.access === 'password') {
    params.set('access', 'password');
  }
  if (options.provider) {
    params.set('provider', options.provider);
  }
  if (options.host) {
    params.set('host', options.host);
  }
  url.search = params.toString();
  url.hash = `#/${route}`;
  return url.href;
}