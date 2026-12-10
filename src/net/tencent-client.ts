import {
  TENCENT_IM_SDK_APP_ID,
  isTencentConfigured,
  tencentHostClientId,
} from './online-config';
import { fetchTencentUserSig } from './tencent-token';
import {
  createEnvelope,
  isOnlineEnvelope,
  shouldHandle,
} from './online-protocol';
import { roomChannelName } from './room-access';
import type {
  OnlineClient,
  OnlineClientOptions,
  OnlineProbeCode,
  OnlineProbeResult,
} from './online-transport';

interface TencentMessageLike {
  from?: unknown;
  to?: unknown;
  conversationType?: unknown;
  payload?: { text?: unknown };
}

interface TencentEventLike {
  data?: TencentMessageLike[];
  type?: unknown;
  error?: unknown;
}

interface TencentChatLike {
  setLogLevel: (level: number) => void;
  on: (
    event: string,
    handler: (event: TencentEventLike) => void,
    context?: unknown,
  ) => void;
  off: (
    event: string,
    handler: (event: TencentEventLike) => void,
    context?: unknown,
  ) => void;
  login: (options: { userID: string; userSig: string }) => Promise<unknown>;
  destroy: () => Promise<void>;
  isReady: () => boolean;
  createTextMessage: (options: {
    to: string;
    conversationType: string;
    payload: { text: string };
  }) => unknown;
  sendMessage: (message: unknown, options?: unknown) => Promise<unknown>;
}

interface TencentSdkLike {
  create: (options: { SDKAppID: number }) => TencentChatLike;
  EVENT: {
    SDK_READY: string;
    SDK_NOT_READY: string;
    MESSAGE_RECEIVED: string;
    KICKED_OUT: string;
  };
  TYPES: {
    CONV_C2C: string;
  };
}

const textEncoder = new TextEncoder();
const TENCENT_MESSAGE_BYTE_LIMIT = 11_500;
const TENCENT_SEND_TIMEOUT_MS = 10_000;
const TENCENT_GUEST_ID_KEY = 'ssap.tencent.guest';

let sdkPromise: Promise<TencentSdkLike> | null = null;

function guestClientId(): string {
  try {
    const stored = globalThis.sessionStorage?.getItem(TENCENT_GUEST_ID_KEY);
    if (stored && /^seasp-p-[a-z0-9]{8,12}$/.test(stored)) {
      return stored;
    }
  } catch (error) {
    // sessionStorage 不可用时退回一次性 ID
  }
  const generated = `seasp-p-${Math.random().toString(36).slice(2, 12).padEnd(10, '0')}`;
  try {
    globalThis.sessionStorage?.setItem(TENCENT_GUEST_ID_KEY, generated);
  } catch (error) {
    // 存储不可用时不影响本次连接
  }
  return generated;
}

async function loadTencentSdk(): Promise<TencentSdkLike> {
  if (!sdkPromise) {
    sdkPromise = import('@tencentcloud/chat')
      .then((imported) => {
        const module = imported as unknown as {
          default?: TencentSdkLike;
        } & Partial<TencentSdkLike>;
        const sdk = module.default ?? (module as TencentSdkLike);
        if (!sdk?.create || !sdk.EVENT || !sdk.TYPES) {
          throw new Error('腾讯云 IM SDK 加载失败');
        }
        return sdk;
      })
      .catch((error) => {
        sdkPromise = null;
        throw error;
      });
  }
  return sdkPromise;
}

function errorCode(error: unknown): number | null {
  if (!error || typeof error !== 'object') {
    return null;
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === 'number' ? code : null;
}

function errorText(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  if (error && typeof error === 'object') {
    const candidate = error as {
      message?: unknown;
      error?: unknown;
      code?: unknown;
    };
    if (typeof candidate.message === 'string' && candidate.message) {
      return candidate.message;
    }
    if (typeof candidate.error === 'string' && candidate.error) {
      return candidate.error;
    }
  }
  return '';
}

function tencentErrorText(error: unknown): string {
  const code = errorCode(error);
  const raw = errorText(error);
  if (code === 72000 || code === 22007 || /DAU|日活跃用户数/i.test(raw)) {
    return '腾讯云 IM 免费版今日活跃用户额度已用完';
  }
  if (code === 6208) {
    return '腾讯云 IM 账号已在其他页面登录';
  }
  if (code === 70001 || code === 6206 || /UserSig|签名.*过期/i.test(raw)) {
    return '腾讯云 IM 登录凭证已过期';
  }
  if (code === 70003) {
    return '腾讯云 IM 用户 ID 不合法';
  }
  if (code === 8001) {
    return '腾讯云 IM 单条消息超过 12KB';
  }
  return raw || '腾讯云 IM 连接失败';
}

function classifyTencentError(error: unknown): {
  code: OnlineProbeCode;
  message: string;
} {
  const message = tencentErrorText(error);
  if (message.includes('额度')) {
    return { code: 'quota', message };
  }
  if (message.includes('超时')) {
    return { code: 'timeout', message };
  }
  if (
    message.includes('凭证') ||
    message.includes('UserSig') ||
    message.includes('登录')
  ) {
    return { code: 'auth', message };
  }
  return { code: 'connect', message };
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

async function destroyChat(chat: TencentChatLike | null): Promise<void> {
  if (!chat) {
    return;
  }
  try {
    await chat.destroy();
  } catch (error) {
    // 销毁失败不影响已经完成的探测或连接
  }
}

interface OpenTencentOptions {
  userId: string;
  roomId: string;
  timeoutMs: number;
  onMessage?: (event: TencentEventLike) => void;
  onConnection?: (connection: OpenTencentConnection) => void;
  onReady?: () => void;
  onNotReady?: () => void;
  onKickedOut?: (event: TencentEventLike) => void;
}

interface OpenTencentConnection {
  chat: TencentChatLike;
  sdk: TencentSdkLike;
}

async function openTencentChat(
  options: OpenTencentOptions,
): Promise<OpenTencentConnection> {
  if (!isTencentConfigured) {
    throw new Error('未配置腾讯云 IM');
  }
  const sig = await fetchTencentUserSig({
    userId: options.userId,
    roomId: options.roomId,
    timeoutMs: options.timeoutMs,
  });
  const sdk = await loadTencentSdk();
  const chat = sdk.create({ SDKAppID: TENCENT_IM_SDK_APP_ID });
  chat.setLogLevel(1);
  // 连接对象必须在 login 前交给调用方，否则 SDK_READY 后立刻到达的首批消息会被丢弃。
  options.onConnection?.({ chat, sdk });

  let ready = false;
  let readyResolve: (() => void) | null = null;
  const readyPromise = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });
  const handleReady = () => {
    ready = true;
    readyResolve?.();
    options.onReady?.();
  };
  const handleNotReady = () => {
    options.onNotReady?.();
  };
  const handleKickedOut = (event: TencentEventLike) => {
    options.onKickedOut?.(event);
  };

  // 事件必须在 login 前注册，否则可能错过 SDK_READY 和首批消息。
  chat.on(sdk.EVENT.SDK_READY, handleReady);
  chat.on(sdk.EVENT.SDK_NOT_READY, handleNotReady);
  chat.on(sdk.EVENT.KICKED_OUT, handleKickedOut);
  if (options.onMessage) {
    chat.on(sdk.EVENT.MESSAGE_RECEIVED, options.onMessage);
  }

  try {
    await withTimeout(
      chat.login({ userID: options.userId, userSig: sig.userSig }),
      options.timeoutMs,
      '登录腾讯云 IM 超时',
    );
    if (!ready) {
      await withTimeout(
        readyPromise,
        options.timeoutMs,
        '等待腾讯云 IM 就绪超时',
      );
    }
    return { chat, sdk };
  } catch (error) {
    await destroyChat(chat);
    throw error;
  }
}

export async function probeTencent(options: {
  userId: string;
  roomId: string;
  timeoutMs?: number;
}): Promise<OnlineProbeResult> {
  if (!isTencentConfigured) {
    return {
      ok: false,
      provider: 'tencent',
      code: 'unconfigured',
      message: '未配置腾讯云 IM',
    };
  }
  const timeoutMs = options.timeoutMs ?? 8000;
  let chat: TencentChatLike | null = null;
  try {
    const connection = await openTencentChat({
      userId: options.userId,
      roomId: options.roomId,
      timeoutMs,
    });
    chat = connection.chat;
    return { ok: true, provider: 'tencent' };
  } catch (error) {
    const failure = classifyTencentError(error);
    return {
      ok: false,
      provider: 'tencent',
      code: failure.code,
      message: failure.message,
    };
  } finally {
    await destroyChat(chat);
  }
}

function guestIdFromChannel(channel: string, roomChannel: string): string | null {
  const prefix = `${roomChannel}-g-`;
  return channel.startsWith(prefix) ? channel.slice(prefix.length) || null : null;
}

export async function createTencentClient(
  options: OnlineClientOptions,
): Promise<OnlineClient> {
  if (!isTencentConfigured) {
    throw new Error('未配置腾讯云 IM');
  }
  const timeoutMs = options.timeoutMs ?? 12_000;
  const role = options.role ?? (options.hostClientId ? 'guest' : 'host');
  const clientId =
    options.clientId?.trim() ||
    (role === 'host'
      ? tencentHostClientId(options.roomId)
      : guestClientId());
  const hostClientId =
    options.hostClientId?.trim() ||
    (role === 'guest' ? tencentHostClientId(options.roomId) : '');
  if (role === 'guest' && !hostClientId) {
    throw new Error('腾讯云 IM 访客缺少房主 ID');
  }

  const channel = roomChannelName(options.roomId, options.channelKey);
  const peers = new Set<string>();
  const sendQueues = new Map<string, Promise<void>>();
  let closed = false;
  let chat: TencentChatLike | null = null;
  let sdk: TencentSdkLike | null = null;

  options.onStatus?.('connecting');

  const handleMessage = (event: TencentEventLike) => {
    if (closed || !sdk) {
      return;
    }
    for (const message of event.data ?? []) {
      if (message.conversationType !== sdk.TYPES.CONV_C2C) {
        continue;
      }
      if (typeof message.from !== 'string' || message.from === clientId) {
        continue;
      }
      if (role === 'guest' && message.from !== hostClientId) {
        continue;
      }
      const text = message.payload?.text;
      if (typeof text !== 'string') {
        continue;
      }
      let envelope: unknown;
      try {
        envelope = JSON.parse(text);
      } catch (error) {
        continue;
      }
      if (
        !isOnlineEnvelope(envelope) ||
        envelope.roomId !== options.roomId ||
        !shouldHandle(envelope, clientId)
      ) {
        continue;
      }
      if (role === 'host') {
        if (envelope.type === 'leave') {
          peers.delete(message.from);
        } else {
          peers.add(message.from);
        }
      }
      options.onMessage(envelope);
    }
  };

  const enqueue = (
    peerId: string,
    envelope: ReturnType<typeof createEnvelope>,
  ) => {
    if (closed || !chat || !sdk) {
      return;
    }
    if (role === 'host') {
      peers.add(peerId);
    }
    const previous = sendQueues.get(peerId) ?? Promise.resolve();
    const next = previous
      .then(async () => {
        if (closed || !chat || !sdk) {
          return;
        }
        const serialized = JSON.stringify(envelope);
        if (
          textEncoder.encode(serialized).byteLength > TENCENT_MESSAGE_BYTE_LIMIT
        ) {
          options.onStatus?.('failed', '腾讯云 IM 单条消息超过 12KB，请重试');
          return;
        }
        const message = chat.createTextMessage({
          to: peerId,
          conversationType: sdk.TYPES.CONV_C2C,
          payload: { text: serialized },
        });
        await withTimeout(
          chat.sendMessage(message),
          TENCENT_SEND_TIMEOUT_MS,
          '腾讯云 IM 消息发送超时',
        );
      })
      .catch((error) => {
        options.onStatus?.(
          'failed',
          `腾讯云 IM 消息发送失败：${tencentErrorText(error)}`,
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
    const envelope = createEnvelope(
      options.roomId,
      clientId,
      type,
      payload,
      to,
    );
    if (role === 'guest') {
      enqueue(hostClientId, envelope);
      return;
    }
    if (to && to !== clientId) {
      enqueue(to, envelope);
      return;
    }
    for (const peerId of peers) {
      enqueue(peerId, envelope);
    }
  };

  let connection: OpenTencentConnection;
  try {
    connection = await openTencentChat({
      userId: clientId,
      roomId: options.roomId,
      timeoutMs,
      onMessage: handleMessage,
      onConnection: (connection) => {
        chat = connection.chat;
        sdk = connection.sdk;
      },
      onReady: () => {
        if (!closed) {
          options.onStatus?.('connected');
        }
      },
      onNotReady: () => {
        if (!closed) {
          options.onStatus?.('connecting', '腾讯云 IM 连接中断，正在重连…');
        }
      },
      onKickedOut: (event) => {
        if (closed) {
          return;
        }
        closed = true;
        const reason = typeof event.type === 'string' ? event.type : '';
        const detail =
          reason === 'userSigExpired'
            ? '腾讯云 IM 登录凭证已过期，请退出后重新进入房间'
            : reason === 'REST_API_Kick'
              ? '腾讯云 IM 连接已被服务端终止'
              : '腾讯云 IM 账号已在其他页面登录';
        options.onStatus?.('failed', detail);
        void destroyChat(chat);
      },
    });
  } catch (error) {
    throw new Error(tencentErrorText(error));
  }
  chat = connection.chat;
  sdk = connection.sdk;
  options.onStatus?.('connected');

  return {
    provider: 'tencent',
    clientId,
    roomId: options.roomId,
    channel,
    send(type, payload, to) {
      sendEnvelope(type, payload, to);
    },
    sendOn(targetChannel, type, payload, to) {
      if (role === 'guest') {
        enqueue(
          hostClientId,
          createEnvelope(options.roomId, clientId, type, payload, to),
        );
        return;
      }
      const peerId =
        (to && to !== clientId ? to : null) ??
        guestIdFromChannel(targetChannel, channel);
      const envelope = createEnvelope(
        options.roomId,
        clientId,
        type,
        payload,
        to,
      );
      if (peerId) {
        enqueue(peerId, envelope);
        return;
      }
      for (const peer of peers) {
        enqueue(peer, envelope);
      }
    },
    publishLobby() {
      // 备用通道没有公共房间目录，房间通过邀请链接或房间码进入。
    },
    leave() {
      if (closed) {
        return;
      }
      const envelope = createEnvelope(options.roomId, clientId, 'leave', {});
      if (role === 'guest') {
        enqueue(hostClientId, envelope);
      } else {
        for (const peerId of peers) {
          enqueue(peerId, envelope);
        }
      }
      closed = true;
      const pending = [...sendQueues.values()];
      setTimeout(() => {
        void Promise.allSettled(pending).then(() => destroyChat(chat));
      }, 250);
    },
  };
}