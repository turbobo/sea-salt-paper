import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type CallbackOptions = {
  onSuccess?: () => void;
  onFailed?: (error?: unknown) => void;
};

const mocks = vi.hoisted(() => {
  const sdk = {
    init: vi.fn(),
    connect: vi.fn((options: CallbackOptions) => {
      options.onSuccess?.();
    }),
    disconnect: vi.fn((options: CallbackOptions) => {
      options.onSuccess?.();
    }),
    pubsub: {
      subscribe: vi.fn((options: CallbackOptions) => {
        options.onSuccess?.();
      }),
      publish: vi.fn((options: CallbackOptions) => {
        options.onSuccess?.();
      }),
      unsubscribe: vi.fn((options: CallbackOptions) => {
        options.onSuccess?.();
      }),
    },
  };
  return { sdk };
});

vi.mock('goeasy', () => ({ default: mocks.sdk }));

describe('online client lifecycle', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv('VITE_GOEASY_APPKEY', 'test-app-key');
    vi.stubEnv('VITE_GOEASY_HOST', 'hangzhou.goeasy.io');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('disconnects with a callback object when leaving a room', async () => {
    const { createOnlineClient } = await import('../online-client');
    const client = await createOnlineClient({
      name: '测试甲',
      roomId: '123456',
      onMessage: () => undefined,
    });

    vi.useFakeTimers();
    client.leave();
    await vi.advanceTimersByTimeAsync(400);

    expect(mocks.sdk.disconnect).toHaveBeenCalledWith(
      expect.objectContaining({
        onSuccess: expect.any(Function),
        onFailed: expect.any(Function),
      }),
    );
    expect(mocks.sdk.disconnect).not.toHaveBeenCalledWith();
  });

  it('maps exhausted GoEasy quota to a user-facing message', async () => {
    mocks.sdk.pubsub.publish.mockImplementationOnce((options: CallbackOptions) => {
      options.onFailed?.({ content: 'No remain messages' });
    });
    const { createOnlineClient } = await import('../online-client');
    const onStatus = vi.fn();
    const client = await createOnlineClient({
      name: '测试甲',
      roomId: '123456',
      onMessage: () => undefined,
      onStatus,
    });

    client.send('sync', {});

    expect(onStatus).toHaveBeenCalledWith(
      'failed',
      expect.stringContaining('本月免费消息额度已用完'),
    );
  });

  it('disconnects with a callback object when closing the lobby directory', async () => {
    const { createOnlineDirectory } = await import('../online-client');
    const directory = await createOnlineDirectory({
      onMessage: () => undefined,
    });

    await directory.close();

    expect(mocks.sdk.disconnect).toHaveBeenCalledWith(
      expect.objectContaining({
        onSuccess: expect.any(Function),
        onFailed: expect.any(Function),
      }),
    );
    expect(mocks.sdk.disconnect).not.toHaveBeenCalledWith();
  });
});
