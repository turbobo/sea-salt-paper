import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type CallbackOptions = {
  onSuccess?: () => void;
  onFailed?: (error?: unknown) => void;
};

const goEasyMocks = vi.hoisted(() => {
  const state: {
    connectError: unknown;
    subscribeError: unknown;
    publishError: unknown;
    publishCalls: number;
    connectCalls: number;
  } = {
    connectError: null,
    subscribeError: null,
    publishError: null,
    publishCalls: 0,
    connectCalls: 0,
  };
  const sdk = {
    init: vi.fn(),
    connect: vi.fn((options: CallbackOptions) => {
      state.connectCalls += 1;
      if (state.connectError) {
        options.onFailed?.(state.connectError);
        return;
      }
      options.onSuccess?.();
    }),
    disconnect: vi.fn((options: CallbackOptions) => {
      options.onSuccess?.();
    }),
    pubsub: {
      subscribe: vi.fn(
        (options: CallbackOptions & { channel: string; onMessage: () => void }) => {
          if (state.subscribeError) {
            options.onFailed?.(state.subscribeError);
            return;
          }
          options.onSuccess?.();
        },
      ),
      publish: vi.fn(
        (options: CallbackOptions & { channel: string; message: string }) => {
          state.publishCalls += 1;
          if (state.publishError) {
            options.onFailed?.(state.publishError);
            return;
          }
          options.onSuccess?.();
        },
      ),
      unsubscribe: vi.fn((options: CallbackOptions) => {
        options.onSuccess?.();
      }),
    },
  };
  return { sdk, state };
});

vi.mock('goeasy', () => ({ default: goEasyMocks.sdk }));

const tencentMocks = vi.hoisted(() => {
  const state: {
    probeError: unknown;
    probeCalls: number;
  } = {
    probeError: null,
    probeCalls: 0,
  };
  const probeTencent = vi.fn(async () => {
    state.probeCalls += 1;
    if (state.probeError) {
      return {
        ok: false,
        provider: 'tencent',
        code: 'connect',
        message: String(state.probeError),
      };
    }
    return { ok: true, provider: 'tencent' };
  });
  return { state, probeTencent };
});

vi.mock('../tencent-client', () => ({
  probeTencent: tencentMocks.probeTencent,
  createTencentClient: vi.fn(),
}));

function resetMocks(): void {
  goEasyMocks.state.connectError = null;
  goEasyMocks.state.subscribeError = null;
  goEasyMocks.state.publishError = null;
  goEasyMocks.state.publishCalls = 0;
  goEasyMocks.state.connectCalls = 0;
  tencentMocks.state.probeError = null;
  tencentMocks.state.probeCalls = 0;
  vi.clearAllMocks();
}

describe('online provider selection', () => {
  beforeEach(() => {
    vi.resetModules();
    resetMocks();
    vi.stubEnv('VITE_GOEASY_APPKEY', 'test-goeasy-key');
    vi.stubEnv('VITE_GOEASY_HOST', 'hangzhou.goeasy.io');
    vi.stubEnv('VITE_TENCENT_IM_SDKAPPID', '1600175749');
    vi.stubEnv('VITE_TENCENT_USERSIG_URL', 'https://example.test/tencent-usersig');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('selects GoEasy only after a real probe publish succeeds', async () => {
    const { selectHostOnlineProvider } = await import('../online-client');
    const selection = await selectHostOnlineProvider({ roomId: '123456' });

    expect(selection.provider).toBe('goeasy');
    expect(goEasyMocks.state.publishCalls).toBe(1);
    expect(tencentMocks.state.probeCalls).toBe(0);
  });

  it('falls back to Tencent IM when GoEasy quota is exhausted', async () => {
    goEasyMocks.state.publishError = { content: 'No remain messages' };
    const { selectHostOnlineProvider } = await import('../online-client');
    const selection = await selectHostOnlineProvider({ roomId: '123456' });

    expect(selection.provider).toBe('tencent');
    expect(selection.notice).toContain('备用通道');
    expect(goEasyMocks.state.publishCalls).toBe(1);
    expect(tencentMocks.probeTencent).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'seasp-h-123456',
        roomId: '123456',
      }),
    );
  });

  it('reports both channels unavailable instead of creating a broken room', async () => {
    goEasyMocks.state.publishError = { content: 'No remain messages' };
    tencentMocks.state.probeError = '腾讯云 IM 登录凭证失败';
    const { selectHostOnlineProvider } = await import('../online-client');

    await expect(selectHostOnlineProvider({ roomId: '123456' })).rejects.toThrow(
      /都不可用/,
    );
  });

  it('respects an explicit Tencent invite hint for guests', async () => {
    const { selectGuestOnlineProvider } = await import('../online-client');
    const selection = await selectGuestOnlineProvider({
      preferred: 'tencent',
    });

    expect(selection.provider).toBe('tencent');
    expect(goEasyMocks.state.connectCalls).toBe(0);
    expect(tencentMocks.state.probeCalls).toBe(0);
  });

  it('switches a guest away from an exhausted GoEasy before connecting', async () => {
    goEasyMocks.state.publishError = { content: 'No remain messages' };
    const { selectGuestOnlineProvider } = await import('../online-client');
    const selection = await selectGuestOnlineProvider();

    expect(selection.provider).toBe('tencent');
    expect(selection.notice).toContain('备用通道');
    expect(goEasyMocks.state.publishCalls).toBe(1);
    expect(tencentMocks.state.probeCalls).toBe(0);
  });

  it('uses Tencent directly when GoEasy is not configured', async () => {
    vi.stubEnv('VITE_GOEASY_APPKEY', '');
    const { selectHostOnlineProvider } = await import('../online-client');
    const selection = await selectHostOnlineProvider({ roomId: '654321' });

    expect(selection.provider).toBe('tencent');
    expect(selection.notice).toContain('未配置 GoEasy');
    expect(goEasyMocks.state.connectCalls).toBe(0);
  });
});