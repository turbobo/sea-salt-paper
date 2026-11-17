// @ts-expect-error GoEasy SDK 没有完整的类型定义
import GoEasySDK from 'goeasy';
import type { OnlineEnvelope, OnlineType } from './online-protocol';
import { createEnvelope, isOnlineEnvelope, shouldHandle } from './online-protocol';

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
  leave(): void;
}

export async function createOnlineClient(options: {
  name: string;
  roomId: string;
  clientId?: string;
  onMessage: (message: OnlineEnvelope) => void;
  onStatus?: (status: 'connecting' | 'connected' | 'failed', detail?: string) => void;
}): Promise<OnlineClient> {
  if (!isOnlineConfigured) {
    throw new Error('未配置 VITE_GOEASY_APPKEY');
  }

  const sdk = GoEasySDK as unknown as GoEasySdk;
  if (!sdkInitialized) {
    sdk.init({ host: HOST, appkey: APP_KEY, modules: ['pubsub'] });
    sdkInitialized = true;
  }

  const clientId =
    options.clientId?.trim() || `p-${Math.random().toString(36).slice(2, 10)}`;
  const roomId = options.roomId;
  const channel = `seasp-room-${roomId}`;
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
    }, 15000);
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

  let closed = false;

  const send = (
    type: OnlineType,
    payload: unknown,
    to?: string,
    sendOptions?: { qos?: 0 | 1 },
  ) => {
    if (closed) return;
    const envelope = createEnvelope(roomId, clientId, type, payload, to);
    sdk.pubsub.publish({
      channel,
      message: JSON.stringify(envelope),
      qos: sendOptions?.qos ?? 0,
      onFailed: () => {
        options.onStatus?.('failed', '消息发送失败');
      },
    });
  };

  return {
    clientId,
    roomId,
    send,
    leave() {
      if (closed) return;
      send('leave', {});
      closed = true;
      setTimeout(() => {
        sdk.pubsub.unsubscribe({ channel });
        sdk.disconnect();
      }, 200);
    },
  };
}