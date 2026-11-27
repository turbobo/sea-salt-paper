import type { OnlineLobbyMessage, OnlineType } from './online-protocol';

export type OnlineProvider = 'goeasy' | 'leancloud';

export type OnlineConnectionStatus = 'connecting' | 'connected' | 'failed';

export type OnlineProbeCode =
  | 'quota'
  | 'unconfigured'
  | 'connect'
  | 'subscribe'
  | 'publish'
  | 'timeout'
  | 'auth';

export interface OnlineProbeResult {
  ok: boolean;
  provider: OnlineProvider;
  code?: OnlineProbeCode;
  message?: string;
}

export interface OnlineProviderSelection {
  provider: OnlineProvider;
  notice?: string;
}

export interface OnlineClientOptions {
  name: string;
  roomId: string;
  channelKey?: string;
  clientId?: string;
  timeoutMs?: number;
  provider?: OnlineProvider;
  role?: 'host' | 'guest';
  hostClientId?: string;
  extraChannel?: (clientId: string) => string;
  onMessage: (message: import('./online-protocol').OnlineEnvelope) => void;
  onStatus?: (status: OnlineConnectionStatus, detail?: string) => void;
}

export interface OnlineClient {
  readonly provider: OnlineProvider;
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