// @ts-expect-error GoEasy SDK 没有完整的类型定义
import GoEasySDK from 'goeasy';
import type { OnlineEnvelope, OnlineType } from './online-protocol';
import {
  LOBBY_CHANNEL,
  createEnvelope,
  isOnlineEnvelope,
  isOnlineLobbyMessage,
  shouldHandle,
  type OnlineLobbyMessage,
} from './online-protocol';
import { roomChannelName } from './room-access';

const APP_KEY = String(import.meta.env.VITE_GOEASY_APPKEY ?? '').trim();
const HOST = String(import.meta.env.VITE_GOEASY_HOST ?? 'hangzhou.goeasy.io').trim();

export const isOnlineConfigured = APP_KEY.length > 0;

type GoEasySdk = {
  init: (options: { host: string; appkey: string; modules: string[] }) => void;
  connect: (options: {
    id: string;
    data?: Record<string, unknown>;
    onSuccess?: () => void;
    onFailed?: (error: unknown) => void;
  }) => void;
  disconnect: (options: {
    onSuccess?: () => void;
    onFailed?: (error: unknown) => void;
  }) => void;
  pubsub: {
    subscribe: (options: {
      channel: string;
      onMessage: (message: { content: string }) => void;
      onSuccess?: () => void;
      onFailed?: (error: unknown) => void;
    }) => void;
    publish: (options: {
      channel: string;
      message: string;
      qos?: number;
      onSuccess?: () => void;
      onFailed?: (error: unknown) => void;
    }) => void;
    unsubscribe: (options: {
      channel: string;
      onSuccess?: () => void;
      onFailed?: (error: unknown) => void;
    }) => void;
  };
};

let sdkInitialized = false;

export interface OnlineClient {
  readonly clientId: string;
  readonly roomId: string;
  readonly channel: string;
  send(
    type: OnlineType,
    payload: unknown,
    to?: string,
    options?: { qos?: 0 | 1 },
  ): void;
  sendOn(
    channel: string,
    type: OnlineType,
    payload: unknown,
    to?: string,
    options?: { qos?: 0 | 1 },
  ): void;
  publishLobby(message: OnlineLobbyMessage): void;
  leave(): void;
}

export interface OnlineDirectory {
  close: () => Promise<void>;
}

function ensureSdk(sdk: GoEasySdk): void {
  if (!sdkInitialized) {
    sdk.init({ host: HOST, appkey: APP_KEY, modules: ['pubsub'] });
    sdkInitialized = true;
  }
}

const noop = () => {};

function errorDetail(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const candidate = error as {
      message?: unknown;
      code?: unknown;
      error?: unknown;
      content?: unknown;
    };
    if (typeof candidate.message === 'string' && candidate.message) return candidate.message;
    if (typeof candidate.content === 'string' && candidate.content) {
      if (candidate.content === 'No remain messages') {
        return '在线服务本月免费消息额度已用完，请改用局域网联机或下月再试';
      }
      return candidate.content;
    }
    if (typeof candidate.code === 'string' && candidate.code) return candidate.code;
    if (typeof candidate.code === 'number') return `错误码 ${candidate.code}`;
    if (typeof candidate.error === 'string' && candidate.error) return candidate.error;
  }
  return '发送失败';
}

function disconnectSdk(sdk: GoEasySdk, done: () => void = noop): void {
  // GoEasy 2.14.9 的 disconnect 必须带回调对象，否则会在 SDK 内部抛 onSuccess 异常。
  try {
    sdk.disconnect({ onSuccess: done, onFailed: done });
  } catch (error) {
    done();
  }
}

function unsubscribeSdk(sdk: GoEasySdk, channel: string, done: () => void = noop): void {
  try {
    sdk.pubsub.unsubscribe({
      channel,
      onSuccess: done,
      onFailed: done,
    });
  } catch (error) {
    done();
  }
}

export async function createOnlineClient(options: {
  name: string;
  roomId: string;
  channelKey?: string;
  clientId?: string;
  timeoutMs?: number;
  extraChannel?: (clientId: string) => string;
  onMessage: (message: OnlineEnvelope) => void;
  onStatus?: (status: 'connecting' | 'connected' | 'failed', detail?: string) => void;
}): Promise<OnlineClient> {
  if (!isOnlineConfigured) {
    throw new Error('未配置 VITE_GOEASY_APPKEY');
  }

  const sdk = GoEasySDK as unknown as GoEasySdk;
  ensureSdk(sdk);

  const clientId =
    options.clientId?.trim() || `p-${Math.random().toString(36).slice(2, 10)}`;
  const roomId = options.roomId;
  const channel = roomChannelName(roomId, options.channelKey);
  const timeoutMs = options.timeoutMs ?? 15_000;
  const extraChannel = options.extraChannel?.(clientId);
  const channels = extraChannel && extraChannel !== channel
    ? [channel, extraChannel]
    : [channel];
  options.onStatus?.('connecting');

  const handleMessage = (message: { content: string }) => {
    let envelope: unknown;
    try {
      envelope = JSON.parse(message.content);
    } catch (error) {
      return;
    }
    if (!isOnlineEnvelope(envelope) || !shouldHandle(envelope, clientId)) {
      return;
    }
    options.onMessage(envelope);
  };

  const subscribed: string[] = [];
  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('连接 GoEasy 超时'));
        }
      }, timeoutMs);
      sdk.connect({
        id: clientId,
        data: { name: options.name },
        onSuccess: () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          options.onStatus?.('connected');
          resolve();
        },
        onFailed: (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          options.onStatus?.('failed', String(error));
          reject(new Error('连接 GoEasy 失败'));
        },
      });
    });

    for (const targetChannel of channels) {
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error('订阅房间超时'));
          }
        }, timeoutMs);
        sdk.pubsub.subscribe({
          channel: targetChannel,
          onMessage: handleMessage,
          onSuccess: () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            subscribed.push(targetChannel);
            resolve();
          },
          onFailed: (error) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            options.onStatus?.('failed', String(error));
            reject(new Error('订阅房间失败'));
          },
        });
      });
    }
  } catch (error) {
    // 连接/订阅失败时释放全局 SDK，避免下一次重连撞上残留连接。
    for (const targetChannel of subscribed) {
      unsubscribeSdk(sdk, targetChannel);
    }
    for (const targetChannel of channels) {
      if (!subscribed.includes(targetChannel)) {
        unsubscribeSdk(sdk, targetChannel);
      }
    }
    disconnectSdk(sdk);
    throw error;
  }

  let closed = false;

  const sendOn = (
    targetChannel: string,
    type: OnlineType,
    payload: unknown,
    to?: string,
    sendOptions?: { qos?: 0 | 1 },
  ) => {
    if (closed) return;
    const envelope = createEnvelope(roomId, clientId, type, payload, to);
    try {
      sdk.pubsub.publish({
        channel: targetChannel,
        message: JSON.stringify(envelope),
        qos: sendOptions?.qos ?? 0,
        onFailed: (error) => {
          options.onStatus?.('failed', `消息发送失败：${errorDetail(error)}`);
        },
      });
    } catch (error) {
      // 单条消息发送异常不应中断同一轮其它座位/分片发送。
      options.onStatus?.('failed', `消息发送失败：${errorDetail(error)}`);
    }
  };

  const send = (
    type: OnlineType,
    payload: unknown,
    to?: string,
    sendOptions?: { qos?: 0 | 1 },
  ) => {
    sendOn(channel, type, payload, to, sendOptions);
  };

  return {
    clientId,
    roomId,
    channel,
    send,
    sendOn,
    publishLobby(message) {
      if (closed) return;
      sdk.pubsub.publish({
        channel: LOBBY_CHANNEL,
        message: JSON.stringify(message),
        qos: 0,
        onFailed: (error) => {
          options.onStatus?.('failed', `房间列表广播失败：${errorDetail(error)}`);
        },
      });
    },
    leave() {
      if (closed) return;
      send('leave', {}, undefined, { qos: 1 });
      closed = true;
      setTimeout(() => {
        for (const targetChannel of channels) {
          unsubscribeSdk(sdk, targetChannel);
        }
        disconnectSdk(sdk);
      }, 350);
    },
  };
}

export async function createOnlineDirectory(options: {
  onMessage: (message: OnlineLobbyMessage) => void;
  onStatus?: (status: 'connecting' | 'connected' | 'failed', detail?: string) => void;
}): Promise<OnlineDirectory> {
  if (!isOnlineConfigured) {
    throw new Error('未配置 VITE_GOEASY_APPKEY');
  }
  const sdk = GoEasySDK as unknown as GoEasySdk;
  ensureSdk(sdk);
  const directoryId = `d-${Math.random().toString(36).slice(2, 10)}`;
  options.onStatus?.('connecting');
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('连接 GoEasy 超时'));
      }
    }, 15000);
    sdk.connect({
      id: directoryId,
      data: { name: '大厅' },
      onSuccess: () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        options.onStatus?.('connected');
        resolve();
      },
      onFailed: (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        options.onStatus?.('failed', String(error));
        reject(new Error('连接 GoEasy 失败'));
      },
    });
  });
  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('订阅房间列表超时'));
        }
      }, 15000);
      sdk.pubsub.subscribe({
        channel: LOBBY_CHANNEL,
        onMessage: (message) => {
          let parsed: unknown;
          try {
            parsed = JSON.parse(message.content);
          } catch (error) {
            return;
          }
          if (isOnlineLobbyMessage(parsed)) {
            options.onMessage(parsed);
          }
        },
        onSuccess: () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve();
        },
        onFailed: (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          options.onStatus?.('failed', String(error));
          reject(new Error('订阅房间列表失败'));
        },
      });
    });
  } catch (error) {
    unsubscribeSdk(sdk, LOBBY_CHANNEL);
    disconnectSdk(sdk);
    throw error;
  }

  let closePromise: Promise<void> | null = null;
  const close = (): Promise<void> => {
    if (closePromise) {
      return closePromise;
    }
    closePromise = new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      // 无论退订回调是否返回，都必须在超时后真正断开，避免残留大厅连接。
      const timer = setTimeout(() => disconnectSdk(sdk, finish), 800);
      const disconnect = () => {
        clearTimeout(timer);
        disconnectSdk(sdk, finish);
      };
      unsubscribeSdk(sdk, LOBBY_CHANNEL, disconnect);
    });
    return closePromise;
  };

  return { close };
}
