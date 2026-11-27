import type { OnlineProvider } from './online-transport';

export const GOEASY_APP_KEY = String(
  import.meta.env.VITE_GOEASY_APPKEY ?? '',
).trim();
export const GOEASY_HOST = String(
  import.meta.env.VITE_GOEASY_HOST ?? 'hangzhou.goeasy.io',
).trim();

export const LEANCLOUD_APP_ID = String(
  import.meta.env.VITE_LEANCLOUD_APP_ID ?? '',
).trim();
export const LEANCLOUD_APP_KEY = String(
  import.meta.env.VITE_LEANCLOUD_APP_KEY ?? '',
).trim();
export const LEANCLOUD_SERVER = String(
  import.meta.env.VITE_LEANCLOUD_SERVER ?? '',
).trim();

export const isGoEasyConfigured = GOEASY_APP_KEY.length > 0;
export const isLeanCloudConfigured =
  LEANCLOUD_APP_ID.length > 0 && LEANCLOUD_APP_KEY.length > 0;
export const isOnlineConfigured = isGoEasyConfigured || isLeanCloudConfigured;

export function leanCloudHostClientId(roomId: string): string {
  return `seasp-h-${roomId}`;
}

export function onlineProviderLabel(provider: OnlineProvider | null): string {
  if (provider === 'leancloud') {
    return 'LeanCloud 备用通道';
  }
  if (provider === 'goeasy') {
    return 'GoEasy 主通道';
  }
  return '在线通道';
}