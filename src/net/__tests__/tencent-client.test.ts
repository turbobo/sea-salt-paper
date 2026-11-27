import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEnvelope, type OnlineEnvelope } from '../online-protocol';

const fake = vi.hoisted(() => {
  type Listener = (event: {
    data?: Array<{
      from?: unknown;
      to?: unknown;
      conversationType?: unknown;
      payload?: { text?: unknown };
    }>;
    type?: unknown;
  }) => void;
  const EVENT = {
    SDK_READY: 'sdkStateReady',
    SDK_NOT_READY: 'sdkStateNotReady',
    MESSAGE_RECEIVED: 'onMessageReceived',
    KICKED_OUT: 'kickedOut',
  };
  const state: {
    loginError: unknown;
    sendError: unknown;
    loginEvent: {
      data?: Array<{
        from?: unknown;
        to?: unknown;
        conversationType?: unknown;
        payload?: { text?: unknown };
      }>;
    } | null;
  } = {
    loginError: null,
    sendError: null,
    loginEvent: null,
  };
  class FakeChat {
    listeners = new Map<string, Listener[]>();
    sent: Array<{ to: string; text: string }> = [];
    ready = false;
    destroyed = false;

    setLogLevel() {}

    on(event: string, listener: Listener) {
      const listeners = this.listeners.get(event) ?? [];
      listeners.push(listener);
      this.listeners.set(event, listeners);
    }

    off(event: string, listener: Listener) {
      const listeners = this.listeners.get(event) ?? [];
      this.listeners.set(
        event,
        listeners.filter((item) => item !== listener),
      );
    }

    async login() {
      if (state.loginError) {
        throw state.loginError;
      }
      this.ready = true;
      this.emit(EVENT.SDK_READY, {});
      if (state.loginEvent) {
        this.emit(EVENT.MESSAGE_RECEIVED, state.loginEvent);
      }
      return {};
    }

    isReady() {
      return this.ready;
    }

    createTextMessage(options: {
      to: string;
      conversationType: string;
      payload: { text: string };
    }) {
      return options;
    }

    async sendMessage(message: {
      to: string;
      payload: { text: string };
    }) {
      if (state.sendError) {
        throw state.sendError;
      }
      this.sent.push({ to: message.to, text: message.payload.text });
    }

    async destroy() {
      this.destroyed = true;
    }

    emit(event: string, payload: Parameters<Listener>[0]) {
      for (const listener of this.listeners.get(event) ?? []) {
        listener(payload);
      }
    }
  }

  const chats: FakeChat[] = [];
  return {
    chats,
    state,
    EVENT,
    sdk: {
      create: vi.fn(() => {
        const chat = new FakeChat();
        chats.push(chat);
        return chat;
      }),
      EVENT,
      TYPES: { CONV_C2C: 'C2C' },
    },
  };
});

vi.mock('@tencentcloud/chat', () => ({ default: fake.sdk }));
vi.mock('../tencent-token', () => ({
  fetchTencentUserSig: vi.fn(async () => ({
    userId: 'seasp-test',
    sdkAppId: 1600175749,
    userSig: 'test-sig',
    expireAt: 1_900_000_000,
  })),
}));

type FakeChatInstance = (typeof fake.chats)[number];

function lastChat(): FakeChatInstance {
  const chat = fake.chats[fake.chats.length - 1];
  if (!chat) {
    throw new Error('missing fake Tencent chat');
  }
  return chat;
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 10));
}

describe('Tencent IM online client', () => {
  beforeEach(() => {
    vi.resetModules();
    fake.chats.length = 0;
    fake.state.loginError = null;
    fake.state.sendError = null;
    fake.state.loginEvent = null;
    vi.stubEnv('VITE_TENCENT_IM_SDKAPPID', '1600175749');
    vi.stubEnv('VITE_TENCENT_USERSIG_URL', 'https://example.test/tencent-usersig');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('creates a host-owned star and routes C2C messages', async () => {
    const hostEvents: OnlineEnvelope[] = [];
    const guestEvents: OnlineEnvelope[] = [];
    const { createTencentClient } = await import('../tencent-client');
    const host = await createTencentClient({
      name: '房主',
      roomId: '123456',
      role: 'host',
      onMessage: (message) => hostEvents.push(message),
    });
    const hostChat = lastChat();
    expect(host.clientId).toBe('seasp-h-123456');

    const guest = await createTencentClient({
      name: '客人',
      roomId: '123456',
      role: 'guest',
      hostClientId: host.clientId,
      onMessage: (message) => guestEvents.push(message),
    });
    const guestChat = lastChat();
    expect(guest.clientId).toMatch(/^seasp-p-/);

    const hello = createEnvelope(
      '123456',
      guest.clientId,
      'hello',
      { name: '客人' },
      host.clientId,
    );
    hostChat.emit(fake.EVENT.MESSAGE_RECEIVED, {
      data: [
        {
          from: guest.clientId,
          to: host.clientId,
          conversationType: 'C2C',
          payload: { text: JSON.stringify(hello) },
        },
      ],
    });
    expect(hostEvents).toHaveLength(1);

    host.sendOn(
      `seasp-room-123456-g-${guest.clientId}`,
      'welcome',
      { seat: 1, started: false },
      guest.clientId,
    );
    await flush();
    expect(hostChat.sent).toHaveLength(1);
    expect(hostChat.sent[0]?.to).toBe(guest.clientId);
    const welcome = JSON.parse(hostChat.sent[0]?.text ?? '{}') as OnlineEnvelope;
    expect(welcome.from).toBe(host.clientId);
    expect(welcome.to).toBe(guest.clientId);
    expect(welcome.type).toBe('welcome');

    guestChat.emit(fake.EVENT.MESSAGE_RECEIVED, {
      data: [
        {
          from: host.clientId,
          to: guest.clientId,
          conversationType: 'C2C',
          payload: { text: hostChat.sent[0]?.text ?? '' },
        },
      ],
    });
    expect(guestEvents).toHaveLength(1);
    expect(guestEvents[0]?.from).toBe(host.clientId);

    guest.send('action', { kind: 'action' }, host.clientId);
    await flush();
    expect(guestChat.sent).toHaveLength(1);
    expect(guestChat.sent[0]?.to).toBe(host.clientId);
    const action = JSON.parse(guestChat.sent[0]?.text ?? '{}') as OnlineEnvelope;
    expect(action.from).toBe(guest.clientId);
    expect(action.to).toBe(host.clientId);
  });

  it('delivers messages that arrive while login is completing', async () => {
    const hostEvents: OnlineEnvelope[] = [];
    fake.state.loginEvent = {
      data: [
        {
          from: 'seasp-p-early',
          to: 'seasp-h-123456',
          conversationType: 'C2C',
          payload: {
            text: JSON.stringify(
              createEnvelope(
                '123456',
                'seasp-p-early',
                'hello',
                {},
                'seasp-h-123456',
              ),
            ),
          },
        },
      ],
    };
    const { createTencentClient } = await import('../tencent-client');
    await createTencentClient({
      name: '房主',
      roomId: '123456',
      role: 'host',
      onMessage: (message) => hostEvents.push(message),
    });

    expect(hostEvents).toHaveLength(1);
    expect(hostEvents[0]?.from).toBe('seasp-p-early');
  });

  it('does not enroll unknown senders with malformed payloads', async () => {
    const { createTencentClient } = await import('../tencent-client');
    const host = await createTencentClient({
      name: '房主',
      roomId: '123456',
      role: 'host',
      onMessage: () => undefined,
    });
    const hostChat = lastChat();
    hostChat.emit(fake.EVENT.MESSAGE_RECEIVED, {
      data: [
        {
          from: 'seasp-p-spam',
          to: host.clientId,
          conversationType: 'C2C',
          payload: { text: 'not-json' },
        },
      ],
    });

    host.send('room', { players: [] });
    await flush();
    expect(hostChat.sent).toHaveLength(0);
  });

  it('broadcasts host messages to known guests', async () => {
    const { createTencentClient } = await import('../tencent-client');
    const host = await createTencentClient({
      name: '房主',
      roomId: '123456',
      role: 'host',
      onMessage: () => undefined,
    });
    const hostChat = lastChat();
    hostChat.emit(fake.EVENT.MESSAGE_RECEIVED, {
      data: [
        {
          from: 'seasp-p-guest',
          to: host.clientId,
          conversationType: 'C2C',
          payload: {
            text: JSON.stringify(
              createEnvelope('123456', 'seasp-p-guest', 'hello', {}, host.clientId),
            ),
          },
        },
      ],
    });

    host.send('room', { players: [] });
    await flush();
    expect(hostChat.sent).toHaveLength(1);
    expect(hostChat.sent[0]?.to).toBe('seasp-p-guest');
  });

  it('stops broadcasting to guests after a valid leave', async () => {
    const { createTencentClient } = await import('../tencent-client');
    const host = await createTencentClient({
      name: '房主',
      roomId: '123456',
      role: 'host',
      onMessage: () => undefined,
    });
    const hostChat = lastChat();
    hostChat.emit(fake.EVENT.MESSAGE_RECEIVED, {
      data: [
        {
          from: 'seasp-p-guest',
          to: host.clientId,
          conversationType: 'C2C',
          payload: {
            text: JSON.stringify(
              createEnvelope('123456', 'seasp-p-guest', 'hello', {}, host.clientId),
            ),
          },
        },
      ],
    });
    host.send('room', { players: [] });
    await flush();
    const sentBeforeLeave = hostChat.sent.length;

    hostChat.emit(fake.EVENT.MESSAGE_RECEIVED, {
      data: [
        {
          from: 'seasp-p-guest',
          to: host.clientId,
          conversationType: 'C2C',
          payload: {
            text: JSON.stringify(
              createEnvelope('123456', 'seasp-p-guest', 'leave', {}, host.clientId),
            ),
          },
        },
      ],
    });
    host.send('room', { players: [] });
    await flush();

    expect(hostChat.sent).toHaveLength(sentBeforeLeave);
  });

  it('ignores stale rooms and non-host senders for guests', async () => {
    const guestEvents: OnlineEnvelope[] = [];
    const { createTencentClient } = await import('../tencent-client');
    const guest = await createTencentClient({
      name: '客人',
      roomId: '123456',
      role: 'guest',
      hostClientId: 'seasp-h-123456',
      onMessage: (message) => guestEvents.push(message),
    });
    const guestChat = lastChat();

    guestChat.emit(fake.EVENT.MESSAGE_RECEIVED, {
      data: [
        {
          from: 'seasp-p-other',
          conversationType: 'C2C',
          payload: {
            text: JSON.stringify(
              createEnvelope('123456', 'seasp-p-other', 'hello', {}),
            ),
          },
        },
        {
          from: 'seasp-h-123456',
          conversationType: 'C2C',
          payload: {
            text: JSON.stringify(
              createEnvelope('654321', 'seasp-h-123456', 'welcome', {}),
            ),
          },
        },
      ],
    });

    expect(guestEvents).toHaveLength(0);
    expect(guest.clientId).toMatch(/^seasp-p-/);
  });

  it('rejects messages larger than the Tencent 12KB limit', async () => {
    const onStatus = vi.fn();
    const { createTencentClient } = await import('../tencent-client');
    const host = await createTencentClient({
      name: '房主',
      roomId: '123456',
      role: 'host',
      onStatus,
      onMessage: () => undefined,
    });
    const hostChat = lastChat();

    host.sendOn(
      'seasp-room-123456-g-seasp-p-guest',
      'room',
      { payload: 'x'.repeat(13_000) },
      'seasp-p-guest',
    );
    await flush();
    expect(hostChat.sent).toHaveLength(0);
    expect(onStatus).toHaveBeenCalledWith(
      'failed',
      expect.stringContaining('12KB'),
    );
  });

  it('reuses a per-tab guest id to reduce Tencent account usage', async () => {
    const values = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
      removeItem: (key: string) => {
        values.delete(key);
      },
    });
    const { createTencentClient } = await import('../tencent-client');
    const first = await createTencentClient({
      name: '客人甲',
      roomId: '123456',
      role: 'guest',
      hostClientId: 'seasp-h-123456',
      onMessage: () => undefined,
    });
    const second = await createTencentClient({
      name: '客人乙',
      roomId: '654321',
      role: 'guest',
      hostClientId: 'seasp-h-654321',
      onMessage: () => undefined,
    });

    expect(first.clientId).toBe(second.clientId);
    expect(first.clientId).toMatch(/^seasp-p-[a-z0-9]{10}$/);
  });

  it('maps UserSig-expired kicks to a readable message', async () => {
    const onStatus = vi.fn();
    const { createTencentClient } = await import('../tencent-client');
    await createTencentClient({
      name: '房主',
      roomId: '123456',
      role: 'host',
      onStatus,
      onMessage: () => undefined,
    });
    const hostChat = lastChat();

    hostChat.emit(fake.EVENT.KICKED_OUT, { type: 'userSigExpired' });
    expect(onStatus).toHaveBeenCalledWith(
      'failed',
      expect.stringContaining('登录凭证已过期'),
    );
  });

  it('maps a daily-active-user quota error to a readable message', async () => {
    fake.state.loginError = { code: 72000, message: 'DAU limit' };
    const { createTencentClient } = await import('../tencent-client');

    await expect(
      createTencentClient({
        name: '房主',
        roomId: '123456',
        role: 'host',
        onMessage: () => undefined,
      }),
    ).rejects.toThrow(/活跃用户额度/);
  });
});