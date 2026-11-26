import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type CallbackOptions = {
  onSuccess?: () => void;
  onFailed?: (error?: unknown) => void;
};

type SubscribeOptions = CallbackOptions & {
  channel: string;
  onMessage: (message: { content: string }) => void;
};
type PublishOptions = CallbackOptions & {
  channel: string;
  message: string;
  qos?: number;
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
      subscribe: vi.fn((options: SubscribeOptions) => {
        mocks.handlers.set(options.channel, options.onMessage);
        options.onSuccess?.();
      }),
      publish: vi.fn((options: PublishOptions) => {
        options.onSuccess?.();
      }),
      unsubscribe: vi.fn((options: SubscribeOptions) => {
        options.onSuccess?.();
      }),
    },
  };
  const handlers = new Map<string, (message: { content: string }) => void>();
  return { sdk, handlers };
});

vi.mock('goeasy', () => ({ default: mocks.sdk }));

describe('online client lifecycle', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mocks.handlers.clear();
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

  it('subscribes to the guest inbox and publishes seat views directly', async () => {
    const { createOnlineClient } = await import('../online-client');
    const { createEnvelope, onlineGuestChannel } = await import('../online-protocol');
    const received: unknown[] = [];
    const client = await createOnlineClient({
      name: '测试乙',
      roomId: '123456',
      extraChannel: (id) => onlineGuestChannel('seasp-room-123456', id),
      onMessage: (message) => received.push(message),
    });

    const channels = mocks.sdk.pubsub.subscribe.mock.calls.map(
      ([options]) => options.channel,
    );
    expect(client.channel).toBe('seasp-room-123456');
    expect(channels).toEqual([
      'seasp-room-123456',
      onlineGuestChannel('seasp-room-123456', client.clientId),
    ]);

    client.sendOn(
      onlineGuestChannel('seasp-room-123456', client.clientId),
      'view',
      { kind: 'view' },
      'host',
      { qos: 1 },
    );

    expect(mocks.sdk.pubsub.publish).toHaveBeenLastCalledWith(
      expect.objectContaining({
        channel: onlineGuestChannel('seasp-room-123456', client.clientId),
        qos: 1,
      }),
    );

    mocks.handlers
      .get(onlineGuestChannel('seasp-room-123456', client.clientId))
      ?.({ content: JSON.stringify(createEnvelope('123456', 'host', 'welcome', {}, client.clientId)) });
    expect(received).toHaveLength(1);
  });

  it('maps exhausted GoEasy quota to a user-facing message', async () => {
    mocks.sdk.pubsub.publish.mockImplementationOnce((options: PublishOptions) => {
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
