import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type JsonResponse = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

describe('Tencent UserSig request', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_TENCENT_IM_SDKAPPID', '1600175749');
    vi.stubEnv(
      'VITE_TENCENT_USERSIG_URL',
      'https://bucket-env.ap-shanghai.app.tcloudbase.com/tencent-usersig',
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('posts userId and roomId and validates the response', async () => {
    const fetchImpl = vi.fn(async (): Promise<JsonResponse> => ({
      ok: true,
      status: 200,
      json: async () => ({
        userId: 'seasp-h-123456',
        sdkAppId: 1600175749,
        userSig: 'signed-value',
        expireAt: 1_900_000_000,
      }),
    }));
    const { fetchTencentUserSig } = await import('../tencent-token');
    const result = await fetchTencentUserSig({
      userId: 'seasp-h-123456',
      roomId: '123456',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result.userSig).toBe('signed-value');
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://bucket-env.ap-shanghai.app.tcloudbase.com/tencent-usersig',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          userId: 'seasp-h-123456',
          roomId: '123456',
        }),
      }),
    );
  });

  it('rejects when the endpoint is not configured', async () => {
    vi.stubEnv('VITE_TENCENT_USERSIG_URL', '');
    const { fetchTencentUserSig } = await import('../tencent-token');

    await expect(
      fetchTencentUserSig({
        userId: 'seasp-h-123456',
        roomId: '123456',
      }),
    ).rejects.toThrow(/VITE_TENCENT_USERSIG_URL/);
  });

  it('surfaces endpoint errors', async () => {
    const fetchImpl = vi.fn(async (): Promise<JsonResponse> => ({
      ok: false,
      status: 400,
      json: async () => ({ code: 'INVALID_USER_ID', message: 'userId 不合法' }),
    }));
    const { fetchTencentUserSig } = await import('../tencent-token');

    await expect(
      fetchTencentUserSig({
        userId: 'seasp-h-123456',
        roomId: '123456',
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/userId 不合法/);
  });

  it('rejects a signature for another SDKAppID', async () => {
    const fetchImpl = vi.fn(async (): Promise<JsonResponse> => ({
      ok: true,
      status: 200,
      json: async () => ({
        userId: 'seasp-h-123456',
        sdkAppId: 1,
        userSig: 'signed-value',
        expireAt: 1_900_000_000,
      }),
    }));
    const { fetchTencentUserSig } = await import('../tencent-token');

    await expect(
      fetchTencentUserSig({
        userId: 'seasp-h-123456',
        roomId: '123456',
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/字段不匹配/);
  });
});
  it('falls back to the same-origin proxy when a CloudBase direct call is blocked', async () => {
    vi.stubGlobal('window', {
      location: {
        protocol: 'https:',
        hostname: 'sea.example.com',
        origin: 'https://sea.example.com',
      },
    });
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          userId: 'seasp-h-123456',
          sdkAppId: 1600175749,
          userSig: 'proxied-value',
          expireAt: 1_900_000_000,
        }),
      });
    const { fetchTencentUserSig, sameOriginUsersigFallback } = await import(
      '../tencent-token'
    );
    expect(
      sameOriginUsersigFallback(
        'https://bucket-env.ap-shanghai.app.tcloudbase.com/tencent-usersig',
      ),
    ).toBe('https://sea.example.com/tencent-usersig');

    const result = await fetchTencentUserSig({
      userId: 'seasp-h-123456',
      roomId: '123456',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result.userSig).toBe('proxied-value');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      'https://sea.example.com/tencent-usersig',
      expect.objectContaining({ method: 'POST' }),
    );
  });
