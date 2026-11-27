import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEnvelope, type OnlineEnvelope } from '../online-protocol';

const fake = vi.hoisted(() => {
  type Listener = (...args: any[]) => void;

  class FakeConversation {
    id = 'conversation';
    sent: string[] = [];

    async send(message: { text?: string }) {
      this.sent.push(message.text ?? '');
    }
  }

  class FakeClient {
    id: string;
    conversations: FakeConversation[] = [];
    private listeners = new Map<string, Listener[]>();
    private closed = false;

    constructor(id: string) {
      this.id = id;
    }

    on(event: string, listener: Listener) {
      const listeners = this.listeners.get(event) ?? [];
      listeners.push(listener);
      this.listeners.set(event, listeners);
      return this;
    }

    async createConversation() {
      const conversation = new FakeConversation();
      this.conversations.push(conversation);
      return conversation;
    }

    async close() {
      this.closed = true;
    }

    emit(event: string, ...args: unknown[]) {
      for (const listener of this.listeners.get(event) ?? []) {
        listener(...args);
      }
    }

    isClosed() {
      return this.closed;
    }
  }

  return {
    clients: [] as FakeClient[],
    FakeConversation,
    FakeClient,
    TextMessage: class {
      text: string;

      constructor(text = '') {
        this.text = text;
      }
    },
    Realtime: class {
      async createIMClient(id: string) {
        const client = new FakeClient(id);
        fake.clients.push(client);
        return client;
      }
    },
  };
});

vi.mock('leancloud-realtime', () => ({
  Realtime: fake.Realtime,
  TextMessage: fake.TextMessage,
}));

type FakeClientInstance = InstanceType<typeof fake.FakeClient>;

function lastClient(): FakeClientInstance {
  const client = fake.clients[fake.clients.length - 1];
  if (!client) {
    throw new Error('missing fake LeanCloud client');
  }
  return client;
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('LeanCloud online client', () => {
  beforeEach(() => {
    vi.resetModules();
    fake.clients.length = 0;
    vi.stubEnv('VITE_LEANCLOUD_APP_ID', 'test-app');
    vi.stubEnv('VITE_LEANCLOUD_APP_KEY', 'test-key');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('creates a host-owned star conversation and routes private messages', async () => {
    const hostEvents: OnlineEnvelope[] = [];
    const guestEvents: OnlineEnvelope[] = [];
    const { createLeanCloudClient } = await import('../leancloud-client');
    const host = await createLeanCloudClient({
      name: '房主',
      roomId: '123456',
      role: 'host',
      onMessage: (message) => hostEvents.push(message),
    });
    const hostClient = lastClient();

    const guest = await createLeanCloudClient({
      name: '客人',
      roomId: '123456',
      role: 'guest',
      hostClientId: host.clientId,
      onMessage: (message) => guestEvents.push(message),
    });
    const guestClient = lastClient();
    const conversation = guestClient.conversations[0];
    expect(conversation).toBeDefined();

    const hello = createEnvelope(
      '123456',
      guest.clientId,
      'hello',
      { name: '客人' },
      host.clientId,
    );
    hostClient.emit(
      'message',
      { from: guest.clientId, text: JSON.stringify(hello) },
      conversation,
    );
    expect(hostEvents).toHaveLength(1);

    host.sendOn(
      `seasp-room-123456-g-${guest.clientId}`,
      'welcome',
      { seat: 1, started: false },
      guest.clientId,
    );
    await flush();
    expect(conversation?.sent).toHaveLength(1);
    const welcome = JSON.parse(conversation?.sent[0] ?? '{}') as OnlineEnvelope;
    expect(welcome.from).toBe(host.clientId);
    expect(welcome.to).toBe(guest.clientId);
    expect(welcome.type).toBe('welcome');

    guestClient.emit(
      'message',
      { from: host.clientId, text: conversation?.sent[0] ?? '' },
      conversation,
    );
    expect(guestEvents).toHaveLength(1);
    expect(guestEvents[0]?.from).toBe(host.clientId);

    guest.send('action', { kind: 'action' }, host.clientId);
    await flush();
    expect(conversation?.sent).toHaveLength(2);
    const action = JSON.parse(conversation?.sent[1] ?? '{}') as OnlineEnvelope;
    expect(action.from).toBe(guest.clientId);
    expect(action.to).toBe(host.clientId);
  });

  it('ignores stale messages from a reused conversation for another room', async () => {
    const hostEvents: OnlineEnvelope[] = [];
    const { createLeanCloudClient } = await import('../leancloud-client');
    const host = await createLeanCloudClient({
      name: '房主',
      roomId: '123456',
      role: 'host',
      onMessage: (message) => hostEvents.push(message),
    });
    const hostClient = lastClient();
    const conversation = new fake.FakeConversation();
    const stale = createEnvelope(
      '654321',
      'guest-1',
      'hello',
      {},
      host.clientId,
    );

    hostClient.emit(
      'message',
      { from: 'guest-1', text: JSON.stringify(stale) },
      conversation,
    );
    expect(hostEvents).toHaveLength(0);
  });

  it('rejects messages larger than the LeanCloud 5KB limit', async () => {
    const hostStatus = vi.fn();
    const { createLeanCloudClient } = await import('../leancloud-client');
    const host = await createLeanCloudClient({
      name: '房主',
      roomId: '123456',
      role: 'host',
      onStatus: hostStatus,
      onMessage: () => undefined,
    });
    const hostClient = lastClient();
    const conversation = new fake.FakeConversation();
    hostClient.emit(
      'message',
      {
        from: 'guest-1',
        text: JSON.stringify(
          createEnvelope('123456', 'guest-1', 'hello', {}, host.clientId),
        ),
      },
      conversation,
    );

    host.send('room', { payload: 'x'.repeat(6000) });
    await flush();
    expect(conversation.sent).toHaveLength(0);
    expect(hostStatus).toHaveBeenCalledWith(
      'failed',
      expect.stringContaining('5KB'),
    );
  });
});