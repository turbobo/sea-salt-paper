import {
  TENCENT_IM_SDK_APP_ID,
  TENCENT_USERSIG_URL,
} from './online-config';

export interface TencentUserSig {
  userId: string;
  sdkAppId: number;
  userSig: string;
  expireAt: number;
}

type FetchLike = typeof fetch;

function messageFromBody(body: unknown): string {
  if (!body || typeof body !== 'object') {
    return '';
  }
  const candidate = body as { message?: unknown; code?: unknown };
  if (typeof candidate.message === 'string' && candidate.message) {
    return candidate.message;
  }
  if (typeof candidate.code === 'string' && candidate.code) {
    return candidate.code;
  }
  return '';
}

type TencentUserSigResponse = {
  userId?: unknown;
  sdkAppId?: unknown;
  userSig?: unknown;
  expireAt?: unknown;
};

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname.endsWith('.localhost')
  );
}

/**
 * CloudBase 直连只在 localhost 被网关回填 CORS；线上 Origin 必须走
 * EdgeOne 同源 /tencent-usersig 代理。配置仍指向 CloudBase 时，
 * 浏览器跨域失败后自动尝试同源代理，避免整条备用通道不可用。
 */
export function sameOriginUsersigFallback(primary: string): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const { protocol, hostname, origin } = window.location;
  if (protocol !== 'http:' && protocol !== 'https:') {
    return null;
  }
  if (isLocalHostname(hostname)) {
    return null;
  }
  let primaryUrl: URL;
  try {
    primaryUrl = new URL(primary, origin);
  } catch (error) {
    return null;
  }
  if (primaryUrl.origin === origin) {
    return null;
  }
  if (!/(^|\.)tcloudbase\.com$/i.test(primaryUrl.hostname)) {
    return null;
  }
  return new URL('/tencent-usersig', origin).toString();
}

function isNetworkFailure(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    (error instanceof Error &&
      /failed to fetch|networkerror|load failed|network request failed/i.test(
        error.message,
      ))
  );
}

async function requestUserSig(
  url: string,
  options: {
    userId: string;
    roomId: string;
    timeoutMs: number;
    fetchImpl?: FetchLike;
  },
): Promise<TencentUserSig> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);
  try {
    const response = await (options.fetchImpl ?? fetch)(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: options.userId, roomId: options.roomId }),
      signal: controller.signal,
    });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch (error) {
      // 非 JSON 响应由下面的统一错误提示处理
    }
    if (!response.ok) {
      const detail = messageFromBody(body);
      throw new Error(
        detail
          ? `获取腾讯 IM 登录凭证失败：${detail}`
          : `获取腾讯 IM 登录凭证失败（HTTP ${response.status}）`,
      );
    }
    if (!body || typeof body !== 'object') {
      throw new Error('获取腾讯 IM 登录凭证失败：响应格式不正确');
    }
    const payload = body as TencentUserSigResponse;
    if (
      typeof payload.userId !== 'string' ||
      payload.userId !== options.userId ||
      typeof payload.userSig !== 'string' ||
      !payload.userSig ||
      typeof payload.sdkAppId !== 'number' ||
      payload.sdkAppId !== TENCENT_IM_SDK_APP_ID ||
      typeof payload.expireAt !== 'number'
    ) {
      throw new Error('获取腾讯 IM 登录凭证失败：返回字段不匹配');
    }
    return {
      userId: payload.userId,
      sdkAppId: payload.sdkAppId,
      userSig: payload.userSig,
      expireAt: payload.expireAt,
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('获取腾讯 IM 登录凭证超时');
    }
    throw error instanceof Error
      ? error
      : new Error('获取腾讯 IM 登录凭证失败');
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchTencentUserSig(options: {
  userId: string;
  roomId: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}): Promise<TencentUserSig> {
  if (!TENCENT_USERSIG_URL) {
    throw new Error('未配置 VITE_TENCENT_USERSIG_URL');
  }
  const timeoutMs = options.timeoutMs ?? 8000;
  try {
    return await requestUserSig(TENCENT_USERSIG_URL, {
      ...options,
      timeoutMs,
    });
  } catch (error) {
    const fallback = sameOriginUsersigFallback(TENCENT_USERSIG_URL);
    if (!fallback || !isNetworkFailure(error)) {
      throw error;
    }
    try {
      return await requestUserSig(fallback, { ...options, timeoutMs });
    } catch (fallbackError) {
      const primary =
        error instanceof Error ? error.message : '获取腾讯 IM 登录凭证失败';
      const proxy =
        fallbackError instanceof Error
          ? fallbackError.message
          : '同源代理不可用';
      throw new Error(`${primary}；同源 /tencent-usersig 代理也不可用：${proxy}`);
    }
  }
}
