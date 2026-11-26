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
  disconnect: (options?: {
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
  send(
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

export async function createOnlineClient(options: {
  name: string;
  roomId: string;
  channelKey?: string;
  clientId?: string;
  timeoutMs?: number;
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
  options.onStatus?.('connecting');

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

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('订阅房间超时'));
        }
      }, timeoutMs);
      sdk.pubsub.subscribe({
        channel,
        onMessage: (message) => {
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
          reject(new Error('订阅房间失败'));
        },
      });
    });
  } catch (error) {
    // 连接/订阅失败时释放全局 SDK，避免下一次重连撞上残留连接。
    sdk.pubsub.unsubscribe({ channel });
    sdk.disconnect();
    throw error;
  }

  let closed = false;

  const send = (
    type: OnlineType,
    payload: unknown,
    to?: string,
    sendOptions?: { qos?: 0 | 1 },
  ) => {
    if (closed) return;
    const envelope = createEnvelope(roomId, clientId, type, payload, to);
    try {
      sdk.pubsub.publish({
        channel,
        message: JSON.stringify(envelope),
        qos: sendOptions?.qos ?? 0,
        onFailed: () => {
          options.onStatus?.('failed', '消息发送失败');
        },
      });
    } catch (error) {
      // 单条消息发送异常不应中断同一轮其它座位/分片发送。
      options.onStatus?.('failed', '消息发送失败');
    }
  };

  return {
    clientId,
    roomId,
    send,
    publishLobby(message) {
      if (closed) return;
      sdk.pubsub.publish({
        channel: LOBBY_CHANNEL,
        message: JSON.stringify(message),
        qos: 0,
        onFailed: () => {
          options.onStatus?.('failed', '房间列表广播失败');
        },
      });
    },
    leave() {
      if (closed) return;
      send('leave', {}, undefined, { qos: 1 });
      closed = true;
      setTimeout(() => {
        sdk.pubsub.unsubscribe({ channel });
        sdk.disconnect();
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
    sdk.disconnect();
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
      const timer = setTimeout(finish, 800);
      const disconnect = () => {
        sdk.disconnect({
          onSuccess: () => {
            clearTimeout(timer);
            finish();
          },
          onFailed: () => {
            clearTimeout(timer);
            finish();
          },
        });
      };
      sdk.pubsub.unsubscribe({
        channel: LOBBY_CHANNEL,
        onSuccess: disconnect,
        onFailed: disconnect,
      });
    });
    return closePromise;
  };

  return { close };
}
