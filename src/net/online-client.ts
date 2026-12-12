// @ts-expect-error GoEasy SDK 没有完整的类型定义
import GoEasySDK from 'goeasy';
import {
  GOEASY_APP_KEY,
  GOEASY_HOST,
  isGoEasyConfigured,
  isTencentConfigured,
  tencentHostClientId,
} from './online-config';
import { createTencentClient, probeTencent } from './tencent-client';
import type { OnlineType } from './online-protocol';
import {
  LOBBY_CHANNEL,
  createEnvelope,
  isOnlineEnvelope,
  isOnlineLobbyMessage,
  shouldHandle,
  type OnlineLobbyMessage,
} from './online-protocol';
import { roomChannelName } from './room-access';
import { netLog } from './net-log';
import type {
  OnlineClient,
  OnlineClientOptions,
  OnlineDirectory,
  OnlineProbeCode,
  OnlineProbeResult,
  OnlineProvider,
  OnlineProviderSelection,
} from './online-transport';

export {
  isGoEasyConfigured,
  isTencentConfigured,
  tencentHostClientId,
} from './online-config';
export { isOnlineConfigured } from './online-config';
export type { OnlineClient, OnlineDirectory, OnlineProvider } from './online-transport';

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

function ensureSdk(sdk: GoEasySdk): void {
  if (!sdkInitialized) {
    sdk.init({ host: GOEASY_HOST, appkey: GOEASY_APP_KEY, modules: ['pubsub'] });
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

function rawErrorText(error: unknown): string {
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
    if (typeof candidate.content === 'string' && candidate.content) return candidate.content;
    if (typeof candidate.code === 'string' && candidate.code) return candidate.code;
    if (typeof candidate.code === 'number') return `错误码 ${candidate.code}`;
    if (typeof candidate.error === 'string' && candidate.error) return candidate.error;
  }
  return '连接失败';
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(timeoutMessage));
    }, timeoutMs);
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function goEasyProbeFailure(
  error: unknown,
  stage: OnlineProbeCode,
): OnlineProbeResult {
  const raw = rawErrorText(error);
  if (/no remain messages|quota/i.test(raw)) {
    return {
      ok: false,
      provider: 'goeasy',
      code: 'quota',
      message: '在线服务本月免费消息额度已用完',
    };
  }
  return {
    ok: false,
    provider: 'goeasy',
    code: raw.includes('超时') ? 'timeout' : stage,
    message: raw,
  };
}

/** 建房前探测：连接、订阅、真实发布一条极小消息，确认额度与通道都可用。 */
export async function probeGoEasy(options: {
  timeoutMs?: number;
} = {}): Promise<OnlineProbeResult> {
  if (!isGoEasyConfigured) {
    return {
      ok: false,
      provider: 'goeasy',
      code: 'unconfigured',
      message: '未配置 VITE_GOEASY_APPKEY',
    };
  }
  const sdk = GoEasySDK as unknown as GoEasySdk;
  ensureSdk(sdk);
  const timeoutMs = options.timeoutMs ?? 5000;
  const probeId = `probe-${Math.random().toString(36).slice(2, 10)}`;
  const channel = `seasp-probe-${probeId}`;
  let stage: OnlineProbeCode = 'connect';
  const startedAt = Date.now();
  netLog('goeasy', 'probe:start', { probeId, timeoutMs });
  try {
    await withTimeout(
      new Promise<void>((resolve, reject) => {
        sdk.connect({
          id: probeId,
          data: { name: '通道探测' },
          onSuccess: resolve,
          onFailed: reject,
        });
      }),
      timeoutMs,
      '连接 GoEasy 超时',
    );
    netLog('goeasy', 'probe:connect', {
      elapsedMs: Date.now() - startedAt,
    });
    stage = 'subscribe';
    await withTimeout(
      new Promise<void>((resolve, reject) => {
        sdk.pubsub.subscribe({
          channel,
          onMessage: () => undefined,
          onSuccess: resolve,
          onFailed: reject,
        });
      }),
      timeoutMs,
      '订阅 GoEasy 探测频道超时',
    );
    netLog('goeasy', 'probe:subscribe', {
      channel,
      elapsedMs: Date.now() - startedAt,
    });
    stage = 'publish';
    await withTimeout(
      new Promise<void>((resolve, reject) => {
        sdk.pubsub.publish({
          channel,
          message: JSON.stringify({ kind: 'probe', ts: Date.now() }),
          qos: 0,
          onSuccess: resolve,
          onFailed: reject,
        });
      }),
      timeoutMs,
      'GoEasy 探测消息发送超时',
    );
    netLog('goeasy', 'probe:ok', {
      elapsedMs: Date.now() - startedAt,
    });
    return { ok: true, provider: 'goeasy' };
  } catch (error) {
    netLog(
      'goeasy',
      'probe:fail',
      {
        stage,
        message: rawErrorText(error),
        elapsedMs: Date.now() - startedAt,
      },
      'warn',
    );
    return goEasyProbeFailure(error, stage);
  } finally {
    unsubscribeSdk(sdk, channel);
    disconnectSdk(sdk);
  }
}

export async function selectHostOnlineProvider(options: {
  roomId: string;
  timeoutMs?: number;
  onProgress?: (message: string) => void;
}): Promise<OnlineProviderSelection> {
  netLog('online', 'select:host', {
    roomId: options.roomId,
    goeasy: isGoEasyConfigured,
    tencent: isTencentConfigured,
  });
  let goEasyFailure: OnlineProbeResult | null = null;
  if (isGoEasyConfigured) {
    options.onProgress?.('正在检测主通道 GoEasy…');
    const result = await probeGoEasy({ timeoutMs: options.timeoutMs });
    if (result.ok) {
      netLog('online', 'select:host-result', { provider: 'goeasy' });
      return { provider: 'goeasy' };
    }
    goEasyFailure = result;
  }

  if (isTencentConfigured) {
    options.onProgress?.(
      isGoEasyConfigured
        ? '主通道不可用，正在检测备用通道腾讯云 IM…'
        : '正在检测备用通道腾讯云 IM…',
    );
    const result = await probeTencent({
      userId: tencentHostClientId(options.roomId),
      roomId: options.roomId,
      timeoutMs: options.timeoutMs,
    });
    if (result.ok) {
      netLog('online', 'select:host-result', {
        provider: 'tencent',
        fallback: isGoEasyConfigured,
      });
      return {
        provider: 'tencent',
        notice: isGoEasyConfigured
          ? '主通道不可用，已自动使用备用通道腾讯云 IM。'
          : '未配置 GoEasy，已使用备用通道腾讯云 IM。',
      };
    }
    netLog(
      'online',
      'select:host-fail',
      { goeasy: goEasyFailure?.message, tencent: result.message },
      'error',
    );
    throw new Error(
      `主通道和备用通道都不可用：${goEasyFailure?.message ?? 'GoEasy 未配置'}；${result.message ?? '腾讯云 IM 连接失败'}`,
    );
  }

  netLog(
    'online',
    'select:host-fail',
    { goeasy: goEasyFailure?.message, tencent: 'unconfigured' },
    'error',
  );
  throw new Error(
    goEasyFailure?.message
      ? `在线主通道不可用：${goEasyFailure.message}`
      : '未配置在线联机通道',
  );
}

export async function selectGuestOnlineProvider(options: {
  preferred?: OnlineProvider | null;
  timeoutMs?: number;
  onProgress?: (message: string) => void;
} = {}): Promise<OnlineProviderSelection> {
  netLog('online', 'select:guest', {
    preferred: options.preferred ?? null,
    goeasy: isGoEasyConfigured,
    tencent: isTencentConfigured,
  });
  if (options.preferred) {
    return { provider: options.preferred };
  }
  if (isGoEasyConfigured) {
    options.onProgress?.('正在检测主通道 GoEasy…');
    const result = await probeGoEasy({ timeoutMs: options.timeoutMs });
    if (result.ok) {
      netLog('online', 'select:guest-result', { provider: 'goeasy' });
      return { provider: 'goeasy' };
    }
    if (isTencentConfigured) {
      netLog('online', 'select:guest-result', {
        provider: 'tencent',
        fallback: true,
        goeasy: result.message,
      });
      return {
        provider: 'tencent',
        notice: '主通道不可用，正在尝试备用通道腾讯云 IM。',
      };
    }
    netLog(
      'online',
      'select:guest-fail',
      { message: result.message },
      'error',
    );
    throw new Error(`在线主通道不可用：${result.message ?? '连接失败'}`);
  }
  if (isTencentConfigured) {
    netLog('online', 'select:guest-result', { provider: 'tencent' });
    return {
      provider: 'tencent',
      notice: '未配置 GoEasy，正在使用备用通道腾讯云 IM。',
    };
  }
  netLog('online', 'select:guest-fail', { reason: 'unconfigured' }, 'error');
  throw new Error('未配置在线联机通道');
}

export async function createOnlineClient(
  options: OnlineClientOptions,
): Promise<OnlineClient> {
  const provider =
    options.provider ??
    (isGoEasyConfigured ? 'goeasy' : isTencentConfigured ? 'tencent' : null);
  if (!provider) {
    throw new Error('未配置在线联机通道');
  }
  netLog('online', 'client:provider', {
    requested: options.provider ?? null,
    selected: provider,
    roomId: options.roomId,
    role: options.role ?? null,
  });
  if (provider === 'tencent') {
    return createTencentClient(options);
  }
  return createGoEasyClient(options);
}

async function createGoEasyClient(
  options: OnlineClientOptions,
): Promise<OnlineClient> {
  if (!isGoEasyConfigured) {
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
  const setStatus: NonNullable<OnlineClientOptions['onStatus']> = (
    status,
    detail,
  ) => {
    netLog(
      'goeasy',
      'status',
      { status, detail },
      status === 'failed' ? 'warn' : 'info',
    );
    options.onStatus?.(status, detail);
  };
  netLog('goeasy', 'client:create', {
    clientId,
    roomId,
    channel,
    channels,
    timeoutMs,
    role: options.role ?? null,
  });
  setStatus('connecting');

  const handleMessage = (message: { content: string }) => {
    let envelope: unknown;
    try {
      envelope = JSON.parse(message.content);
    } catch (error) {
      netLog('goeasy', 'recv:drop', { reason: 'bad-json' }, 'debug');
      return;
    }
    if (!isOnlineEnvelope(envelope) || !shouldHandle(envelope, clientId)) {
      netLog(
        'goeasy',
        'recv:drop',
        { reason: 'filtered', type: (envelope as { type?: unknown })?.type },
        'debug',
      );
      return;
    }
    netLog(
      'goeasy',
      'recv',
      {
        type: envelope.type,
        from: envelope.from,
        to: envelope.to,
        bytes: message.content.length,
      },
      'debug',
    );
    options.onMessage(envelope);
  };

  const subscribed: string[] = [];
  const connectStartedAt = Date.now();
  netLog('goeasy', 'connect:start', { clientId, timeoutMs });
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
          netLog('goeasy', 'connect:ok', {
            elapsedMs: Date.now() - connectStartedAt,
          });
          setStatus('connected');
          resolve();
        },
        onFailed: (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          netLog(
            'goeasy',
            'connect:fail',
            {
              message: errorDetail(error),
              elapsedMs: Date.now() - connectStartedAt,
            },
            'warn',
          );
          setStatus('failed', String(error));
          reject(new Error('连接 GoEasy 失败'));
        },
      });
    });

    for (const targetChannel of channels) {
      const subscribeStartedAt = Date.now();
      netLog('goeasy', 'subscribe:start', { channel: targetChannel });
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
            netLog('goeasy', 'subscribe:ok', {
              channel: targetChannel,
              elapsedMs: Date.now() - subscribeStartedAt,
            });
            resolve();
          },
          onFailed: (error) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            netLog(
              'goeasy',
              'subscribe:fail',
              {
                channel: targetChannel,
                message: errorDetail(error),
                elapsedMs: Date.now() - subscribeStartedAt,
              },
              'warn',
            );
            setStatus('failed', String(error));
            reject(new Error('订阅房间失败'));
          },
        });
      });
    }
    netLog('goeasy', 'client:ready', { clientId, channels });
  } catch (error) {
    // 连接/订阅失败时释放全局 SDK，避免下一次重连撞上残留连接。
    netLog(
      'goeasy',
      'client:fail',
      { message: errorDetail(error), elapsedMs: Date.now() - connectStartedAt },
      'error',
    );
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
    if (closed) {
      netLog(
        'goeasy',
        'send:drop',
        { type, channel: targetChannel, reason: 'closed' },
        'debug',
      );
      return;
    }
    const envelope = createEnvelope(roomId, clientId, type, payload, to);
    const serialized = JSON.stringify(envelope);
    netLog(
      'goeasy',
      'send',
      {
        type,
        channel: targetChannel,
        to,
        qos: sendOptions?.qos ?? 0,
        bytes: serialized.length,
      },
      'debug',
    );
    try {
      sdk.pubsub.publish({
        channel: targetChannel,
        message: serialized,
        qos: sendOptions?.qos ?? 0,
        onFailed: (error) => {
          netLog(
            'goeasy',
            'send:fail',
            {
              type,
              channel: targetChannel,
              to,
              message: errorDetail(error),
            },
            'warn',
          );
          setStatus('failed', `消息发送失败：${errorDetail(error)}`);
        },
      });
    } catch (error) {
      // 单条消息发送异常不应中断同一轮其它座位/分片发送。
      netLog(
        'goeasy',
        'send:fail',
        { type, channel: targetChannel, to, message: errorDetail(error) },
        'warn',
      );
      setStatus('failed', `消息发送失败：${errorDetail(error)}`);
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
    provider: 'goeasy',
    clientId,
    roomId,
    channel,
    send,
    sendOn,
    publishLobby(message) {
      if (closed) return;
      netLog(
        'goeasy',
        'lobby:publish',
        { kind: message.kind, roomId: message.roomId },
        'debug',
      );
      sdk.pubsub.publish({
        channel: LOBBY_CHANNEL,
        message: JSON.stringify(message),
        qos: 0,
        onFailed: (error) => {
          netLog(
            'goeasy',
            'lobby:fail',
            { kind: message.kind, message: errorDetail(error) },
            'warn',
          );
          setStatus(
            'failed',
            `房间列表广播失败：${errorDetail(error)}`,
          );
        },
      });
    },
    leave() {
      if (closed) return;
      netLog('goeasy', 'leave', { clientId, channels });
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
  if (!isGoEasyConfigured) {
    throw new Error('未配置 VITE_GOEASY_APPKEY');
  }
  const sdk = GoEasySDK as unknown as GoEasySdk;
  ensureSdk(sdk);
  const directoryId = `d-${Math.random().toString(36).slice(2, 10)}`;
  const setStatus: NonNullable<typeof options.onStatus> = (status, detail) => {
    netLog(
      'goeasy',
      'directory:status',
      { status, detail },
      status === 'failed' ? 'warn' : 'info',
    );
    options.onStatus?.(status, detail);
  };
  const startedAt = Date.now();
  netLog('goeasy', 'directory:connect:start', { directoryId });
  setStatus('connecting');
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
        netLog('goeasy', 'directory:connect:ok', {
          elapsedMs: Date.now() - startedAt,
        });
        setStatus('connected');
        resolve();
      },
      onFailed: (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        netLog(
          'goeasy',
          'directory:connect:fail',
          { message: errorDetail(error), elapsedMs: Date.now() - startedAt },
          'warn',
        );
        setStatus('failed', String(error));
        reject(new Error('连接 GoEasy 失败'));
      },
    });
  });
  try {
    const subscribeStartedAt = Date.now();
    netLog('goeasy', 'directory:subscribe:start', {
      channel: LOBBY_CHANNEL,
    });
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
            netLog('goeasy', 'directory:recv:drop', { reason: 'bad-json' }, 'debug');
            return;
          }
          if (isOnlineLobbyMessage(parsed)) {
            options.onMessage(parsed);
          } else {
            netLog(
              'goeasy',
              'directory:recv:drop',
              { reason: 'invalid' },
              'debug',
            );
          }
        },
        onSuccess: () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          netLog('goeasy', 'directory:subscribe:ok', {
            elapsedMs: Date.now() - subscribeStartedAt,
          });
          resolve();
        },
        onFailed: (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          netLog(
            'goeasy',
            'directory:subscribe:fail',
            {
              message: errorDetail(error),
              elapsedMs: Date.now() - subscribeStartedAt,
            },
            'warn',
          );
          setStatus('failed', String(error));
          reject(new Error('订阅房间列表失败'));
        },
      });
    });
  } catch (error) {
    netLog(
      'goeasy',
      'directory:fail',
      { message: errorDetail(error) },
      'error',
    );
    unsubscribeSdk(sdk, LOBBY_CHANNEL);
    disconnectSdk(sdk);
    throw error;
  }

  let closePromise: Promise<void> | null = null;
  const close = (): Promise<void> => {
    if (closePromise) {
      return closePromise;
    }
    netLog('goeasy', 'directory:close', undefined, 'debug');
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
