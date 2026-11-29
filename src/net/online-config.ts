import type { OnlineProvider } from './online-transport';

export const GOEASY_APP_KEY = String(
  import.meta.env.VITE_GOEASY_APPKEY ?? '',
).trim();
export const GOEASY_HOST = String(
  import.meta.env.VITE_GOEASY_HOST ?? 'hangzhou.goeasy.io',
).trim();

export const TENCENT_IM_SDK_APP_ID = Number(
  String(import.meta.env.VITE_TENCENT_IM_SDKAPPID ?? '').trim(),
);
function defaultSameOriginUsersigUrl(): string {
  if (typeof window === 'undefined') {
    return '';
  }
  const { protocol, hostname } = window.location;
  if (protocol !== 'http:' && protocol !== 'https:') {
    return '';
  }
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname.endsWith('.localhost')
  ) {
    return '';
  }
  // EdgeOne 部署时即使忘记配 VITE_TENCENT_USERSIG_URL，也优先使用同源代理；
  // 本地 dev 不设默认，避免把 /tencent-usersig 发到 Vite 404。
  return '/tencent-usersig';
}

export const TENCENT_USERSIG_URL =
  String(import.meta.env.VITE_TENCENT_USERSIG_URL ?? '').trim() ||
  defaultSameOriginUsersigUrl();

export const isGoEasyConfigured = GOEASY_APP_KEY.length > 0;
export const isTencentConfigured =
  Number.isInteger(TENCENT_IM_SDK_APP_ID) &&
  TENCENT_IM_SDK_APP_ID > 0 &&
  TENCENT_USERSIG_URL.length > 0;
export const isOnlineConfigured = isGoEasyConfigured || isTencentConfigured;

/** 腾讯 IM 房主账号由房间码确定，访客无需房主在线目录即可定向发消息。 */
export function tencentHostClientId(roomId: string): string {
  return `seasp-h-${roomId}`;
}

export function onlineProviderLabel(provider: OnlineProvider | null): string {
  if (provider === 'tencent') {
    return '腾讯云 IM 备用通道';
  }
  if (provider === 'goeasy') {
    return 'GoEasy 主通道';
  }
  return '在线通道';
}