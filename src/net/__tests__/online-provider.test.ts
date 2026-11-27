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

const leanCloudMocks = vi.hoisted(() => {
  const state: {
    loginError: unknown;
    loginCalls: number;
    closeCalls: number;
  } = {
    loginError: null,
    loginCalls: 0,
    closeCalls: 0,
  };
  class TextMessage {
    text: string;

    constructor(text = '') {
      this.text = text;
    }
  }
  class Realtime {
    async createIMClient(id: string) {
      state.loginCalls += 1;
      if (state.loginError) {
        throw state.loginError;
      }
      return {
        id,
        on: () => undefined,
        createConversation: async () => ({
          id: 'conversation',
          send: async () => undefined,
        }),
        close: async () => {
          state.closeCalls += 1;
        },
      };
    }
  }
  return { state, TextMessage, Realtime };
});

vi.mock('leancloud-realtime', () => ({
  Realtime: leanCloudMocks.Realtime,
  TextMessage: leanCloudMocks.TextMessage,
}));

function resetMocks(): void {
  goEasyMocks.state.connectError = null;
  goEasyMocks.state.subscribeError = null;
  goEasyMocks.state.publishError = null;
  goEasyMocks.state.publishCalls = 0;
  goEasyMocks.state.connectCalls = 0;
  leanCloudMocks.state.loginError = null;
  leanCloudMocks.state.loginCalls = 0;
  leanCloudMocks.state.closeCalls = 0;
  vi.clearAllMocks();
}

describe('online provider selection', () => {
  beforeEach(() => {
    vi.resetModules();
    resetMocks();
    vi.stubEnv('VITE_GOEASY_APPKEY', 'test-goeasy-key');
    vi.stubEnv('VITE_GOEASY_HOST', 'hangzhou.goeasy.io');
    vi.stubEnv('VITE_LEANCLOUD_APP_ID', 'test-leancloud-app');
    vi.stubEnv('VITE_LEANCLOUD_APP_KEY', 'test-leancloud-key');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('selects GoEasy only after a real probe publish succeeds', async () => {
    const { selectHostOnlineProvider } = await import('../online-client');
    const selection = await selectHostOnlineProvider({
      leanCloudClientId: 'seasp-h-123456',
    });

    expect(selection.provider).toBe('goeasy');
    expect(goEasyMocks.state.publishCalls).toBe(1);
    expect(leanCloudMocks.state.loginCalls).toBe(0);
  });

  it('falls back to LeanCloud when GoEasy quota is exhausted', async () => {
    goEasyMocks.state.publishError = { content: 'No remain messages' };
    const { selectHostOnlineProvider } = await import('../online-client');
    const selection = await selectHostOnlineProvider({
      leanCloudClientId: 'seasp-h-123456',
    });

    expect(selection.provider).toBe('leancloud');
    expect(selection.notice).toContain('备用通道');
    expect(goEasyMocks.state.publishCalls).toBe(1);
    expect(leanCloudMocks.state.loginCalls).toBe(1);
  });

  it('reports both channels unavailable instead of creating a broken room', async () => {
    goEasyMocks.state.publishError = { content: 'No remain messages' };
    leanCloudMocks.state.loginError = { code: 4113, message: 'quota' };
    const { selectHostOnlineProvider } = await import('../online-client');

    await expect(
      selectHostOnlineProvider({ leanCloudClientId: 'seasp-h-123456' }),
    ).rejects.toThrow(/都不可用/);
  });

  it('respects an explicit LeanCloud invite hint for guests', async () => {
    const { selectGuestOnlineProvider } = await import('../online-client');
    const selection = await selectGuestOnlineProvider({
      preferred: 'leancloud',
    });

    expect(selection.provider).toBe('leancloud');
    expect(goEasyMocks.state.connectCalls).toBe(0);
    expect(leanCloudMocks.state.loginCalls).toBe(0);
  });

  it('switches a guest away from an exhausted GoEasy before connecting', async () => {
    goEasyMocks.state.publishError = { content: 'No remain messages' };
    const { selectGuestOnlineProvider } = await import('../online-client');
    const selection = await selectGuestOnlineProvider();

    expect(selection.provider).toBe('leancloud');
    expect(selection.notice).toContain('备用通道');
    expect(goEasyMocks.state.publishCalls).toBe(1);
    expect(leanCloudMocks.state.loginCalls).toBe(0);
  });
});