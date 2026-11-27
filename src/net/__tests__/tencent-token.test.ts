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
      'https://example.test/tencent-usersig',
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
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
      'https://example.test/tencent-usersig',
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