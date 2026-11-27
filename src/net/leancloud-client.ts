import {
  LEANCLOUD_APP_ID,
  LEANCLOUD_APP_KEY,
  LEANCLOUD_SERVER,
  isLeanCloudConfigured,
} from './online-config';
import {
  createEnvelope,
  isOnlineEnvelope,
  shouldHandle,
} from './online-protocol';
import type {
  OnlineClient,
  OnlineClientOptions,
  OnlineProbeCode,
  OnlineProbeResult,
} from './online-transport';

interface LeanCloudMessageLike {
  from?: string;
  text?: string;
}

interface LeanCloudConversationLike {
  id: string;
  send: (message: unknown, options?: unknown) => Promise<unknown>;
}

interface LeanCloudClientLike {
  id: string;
  on: (event: string, listener: (...args: any[]) => void) => unknown;
  createConversation: (options: Record<string, unknown>) => Promise<LeanCloudConversationLike>;
  close: () => Promise<void>;
}

interface LeanCloudRealtimeLike {
  createIMClient: (clientId: string) => Promise<LeanCloudClientLike>;
}

interface LeanCloudTextMessageCtor {
  new (text?: string): unknown;
}

interface LeanCloudModule {
  Realtime: new (options: Record<string, unknown>) => LeanCloudRealtimeLike;
  TextMessage: LeanCloudTextMessageCtor;
}

interface LeanCloudConnection {
  client: LeanCloudClientLike;
  TextMessage: LeanCloudTextMessageCtor;
}

const MESSAGE_BYTE_LIMIT = 5000;
const textEncoder = new TextEncoder();

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  if (error && typeof error === 'object') {
    const candidate = error as { message?: unknown; detail?: unknown; code?: unknown };
    if (typeof candidate.message === 'string' && candidate.message) {
      return candidate.message;
    }
    if (typeof candidate.detail === 'string' && candidate.detail) {
      return candidate.detail;
    }
    if (typeof candidate.code === 'number') {
      return `LeanCloud 错误码 ${candidate.code}`;
    }
  }
  return 'LeanCloud 连接失败';
}

function classifyLeanCloudError(error: unknown): {
  code: OnlineProbeCode;
  message: string;
} {
  const candidate = error as { code?: unknown; name?: unknown } | null;
  const numericCode =
    candidate && typeof candidate.code === 'number' ? candidate.code : null;
  const raw = getErrorMessage(error);
  if (numericCode === 4113) {
    return { code: 'quota', message: 'LeanCloud 今日登录用户额度已用完' };
  }
  if (numericCode === 4116) {
    return { code: 'quota', message: 'LeanCloud 消息发送频率超过限制' };
  }
  if (numericCode === 4110) {
    return { code: 'auth', message: 'LeanCloud 安全域名未配置，当前页面不在允许域名内' };
  }
  if (numericCode === 4102 || numericCode === 4103) {
    return { code: 'auth', message: 'LeanCloud 登录校验失败' };
  }
  if (numericCode === 4107 || numericCode === 4108) {
    return { code: 'timeout', message: 'LeanCloud 连接超时' };
  }
  if (numericCode === 4109) {
    return { code: 'publish', message: 'LeanCloud 单条消息超过 5KB' };
  }
  if (numericCode === 4200 || numericCode === 4201) {
    return { code: 'connect', message: 'LeanCloud 服务暂时不可用' };
  }
  return { code: 'connect', message: raw };
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      reject(new Error(timeoutMessage));
    }, timeoutMs);
    promise.then(
      (value) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function loadLeanCloudModule(): Promise<LeanCloudModule> {
  const imported = (await import('leancloud-realtime')) as unknown as
    | LeanCloudModule
    | { default?: LeanCloudModule };
  const module =
    'Realtime' in imported && imported.Realtime
      ? imported
      : (imported as { default?: LeanCloudModule }).default;
  if (!module?.Realtime || !module.TextMessage) {
    throw new Error('LeanCloud SDK 加载失败');
  }
  return module;
}

async function openLeanCloudConnection(
  clientId: string,
  timeoutMs: number,
): Promise<LeanCloudConnection> {
  if (!isLeanCloudConfigured) {
    throw new Error('未配置 LeanCloud');
  }
  const module = await loadLeanCloudModule();
  const options: Record<string, unknown> = {
    appId: LEANCLOUD_APP_ID,
    appKey: LEANCLOUD_APP_KEY,
  };
  if (LEANCLOUD_SERVER) {
    options.server = LEANCLOUD_SERVER;
  }
  const realtime = new module.Realtime(options);
  const client = await withTimeout(
    realtime.createIMClient(clientId),
    timeoutMs,
    '连接 LeanCloud 超时',
  );
  return { client, TextMessage: module.TextMessage };
}

export async function probeLeanCloud(options: {
  clientId: string;
  timeoutMs?: number;
}): Promise<OnlineProbeResult> {
  if (!isLeanCloudConfigured) {
    return {
      ok: false,
      provider: 'leancloud',
      code: 'unconfigured',
      message: '未配置 LeanCloud',
    };
  }
  const timeoutMs = options.timeoutMs ?? 6000;
  let connection: LeanCloudConnection | null = null;
  try {
    connection = await openLeanCloudConnection(options.clientId, timeoutMs);
    return { ok: true, provider: 'leancloud' };
  } catch (error) {
    const failure = classifyLeanCloudError(error);
    return {
      ok: false,
      provider: 'leancloud',
      code: failure.code,
      message: failure.message,
    };
  } finally {
    if (connection) {
      try {
        await connection.client.close();
      } catch (error) {
        // 探测结束后关闭失败不影响选择结果
      }
    }
  }
}

function guestIdFromChannel(channel: string, roomChannel: string): string | null {
  const prefix = `${roomChannel}-g-`;
  return channel.startsWith(prefix) ? channel.slice(prefix.length) || null : null;
}

export async function createLeanCloudClient(
  options: OnlineClientOptions,
): Promise<OnlineClient> {
  if (!isLeanCloudConfigured) {
    throw new Error('未配置 LeanCloud');
  }
  const timeoutMs = options.timeoutMs ?? 12_000;
  const role = options.role ?? (options.hostClientId ? 'guest' : 'host');
  const clientId =
    options.clientId?.trim() ||
    (role === 'host'
      ? `seasp-h-${options.roomId}`
      : `p-${Math.random().toString(36).slice(2, 10)}`);
  const hostClientId = options.hostClientId?.trim() || '';
  if (role === 'guest' && !hostClientId) {
    throw new Error('LeanCloud 访客缺少房主 ID');
  }

  options.onStatus?.('connecting');
  const connection = await openLeanCloudConnection(clientId, timeoutMs);
  const { client, TextMessage } = connection;
  const roomId = options.roomId;
  const channel = `seasp-room-${roomId}`;
  const peers = new Map<string, LeanCloudConversationLike>();
  const sendQueues = new Map<string, Promise<void>>();
  let closed = false;

  const createPeerConversation = async (
    peerId: string,
  ): Promise<LeanCloudConversationLike> => {
    const conversation = await client.createConversation({
      members: [peerId],
      unique: true,
      name: `seasp-room-${roomId}`,
    });
    peers.set(peerId, conversation);
    return conversation;
  };

  const handleMessage = (
    message: LeanCloudMessageLike,
    conversation?: LeanCloudConversationLike,
  ) => {
    if (!message || typeof message.from !== 'string' || message.from === clientId) {
      return;
    }
    if (conversation) {
      peers.set(message.from, conversation);
    }
    if (typeof message.text !== 'string') {
      return;
    }
    let envelope: unknown;
    try {
      envelope = JSON.parse(message.text);
    } catch (error) {
      return;
    }
    // 复用的 unique 对话可能带着上一局的离线消息，必须按本房过滤。
    if (
      !isOnlineEnvelope(envelope) ||
      envelope.roomId !== roomId ||
      !shouldHandle(envelope, clientId)
    ) {
      return;
    }
    options.onMessage(envelope);
  };

  const enqueue = (peerId: string, envelope: ReturnType<typeof createEnvelope>) => {
    if (closed) {
      return;
    }
    const previous = sendQueues.get(peerId) ?? Promise.resolve();
    const next = previous
      .then(async () => {
        let conversation = peers.get(peerId);
        if (!conversation) {
          conversation = await createPeerConversation(peerId);
        }
        const serialized = JSON.stringify(envelope);
        if (textEncoder.encode(serialized).byteLength > MESSAGE_BYTE_LIMIT) {
          options.onStatus?.('failed', '备用通道消息超过 5KB，请重试');
          return;
        }
        await conversation.send(new TextMessage(serialized));
      })
      .catch((error) => {
        options.onStatus?.(
          'failed',
          `备用通道消息发送失败：${getErrorMessage(error)}`,
        );
      });
    sendQueues.set(peerId, next);
    void next.finally(() => {
      if (sendQueues.get(peerId) === next) {
        sendQueues.delete(peerId);
      }
    });
  };

  const sendEnvelope = (
    type: Parameters<OnlineClient['send']>[0],
    payload: unknown,
    to?: string,
  ) => {
    const envelope = createEnvelope(roomId, clientId, type, payload, to);
    if (role === 'guest') {
      enqueue(hostClientId, envelope);
      return;
    }
    if (to && to !== clientId) {
      enqueue(to, envelope);
      return;
    }
    for (const peerId of peers.keys()) {
      enqueue(peerId, envelope);
    }
  };

  client.on('message', handleMessage);
  client.on('disconnect', () => {
    if (!closed) {
      options.onStatus?.('connecting', '备用通道连接中断，正在重连…');
    }
  });
  client.on('reconnect', () => {
    if (!closed) {
      options.onStatus?.('connected');
    }
  });
  client.on('reconnecterror', (error: unknown) => {
    if (!closed) {
      options.onStatus?.(
        'failed',
        `备用通道重连失败：${getErrorMessage(error)}`,
      );
    }
  });
  client.on('close', () => {
    if (!closed) {
      options.onStatus?.('failed', '备用通道连接已关闭');
    }
  });

  if (role === 'guest') {
    try {
      await createPeerConversation(hostClientId);
    } catch (error) {
      try {
        await client.close();
      } catch {
        // 创建对话失败后关闭连接，不覆盖原始错误
      }
      throw error;
    }
  }

  options.onStatus?.('connected');

  return {
    provider: 'leancloud',
    clientId,
    roomId,
    channel,
    send(type, payload, to) {
      sendEnvelope(type, payload, to);
    },
    sendOn(targetChannel, type, payload, to) {
      const peerId =
        (to && to !== clientId ? to : null) ??
        guestIdFromChannel(targetChannel, channel) ??
        (role === 'guest' ? hostClientId : null);
      if (peerId) {
        enqueue(peerId, createEnvelope(roomId, clientId, type, payload, to));
        return;
      }
      for (const peer of peers.keys()) {
        enqueue(peer, createEnvelope(roomId, clientId, type, payload, to));
      }
    },
    publishLobby() {
      // 备用通道暂不接入公共房间列表，房间通过邀请链接/房间码进入。
    },
    leave() {
      if (closed) {
        return;
      }
      if (role === 'guest') {
        enqueue(
          hostClientId,
          createEnvelope(roomId, clientId, 'leave', {}),
        );
      } else {
        for (const peerId of peers.keys()) {
          enqueue(peerId, createEnvelope(roomId, clientId, 'leave', {}));
        }
      }
      closed = true;
      const pending = [...sendQueues.values()];
      setTimeout(() => {
        void Promise.allSettled(pending).then(() => client.close());
      }, 250);
    },
  };
}