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
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await (options.fetchImpl ?? fetch)(TENCENT_USERSIG_URL, {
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
    const payload = body as {
      userId?: unknown;
      sdkAppId?: unknown;
      userSig?: unknown;
      expireAt?: unknown;
    };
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