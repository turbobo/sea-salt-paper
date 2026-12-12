import { useCallback, useEffect, useRef, useState } from 'react';
import { RoomPage } from '../components/RoomLobbyView';
import { GameTable } from './GameTable';
import {
  createOnlineClient,
  createOnlineDirectory,
  isGoEasyConfigured,
  isOnlineConfigured,
  isTencentConfigured,
  selectGuestOnlineProvider,
  selectHostOnlineProvider,
  tencentHostClientId,
  type OnlineClient,
  type OnlineDirectory,
  type OnlineProvider,
} from '../../net/online-client';
import { onlineProviderLabel } from '../../net/online-config';
import {
  LOBBY_HEARTBEAT_MS,
  joinOnlineViewChunks,
  makeOnlineViewPayload,
  makeRoomCode,
  nextSeat,
  onlineGuestChannel,
  onlineGuestDeliveryChannel,
  splitOnlineView,
  type OnlineAckPayload,
  type OnlineEnvelope,
  type OnlineLobbyMessage,
  type OnlinePlayer,
  type OnlineRelay,
  type OnlineType,
  type OnlineViewChunkPayload,
  type OnlineViewPayload,
} from '../../net/online-protocol';
import {
  ROOM_LIST_TTL_MS,
  mergeRoomSummaries,
  pruneRoomSummaries,
  type RoomSummary,
} from '../../net/room-summary';
import {
  channelKeyForAccess,
  isRoomAccess,
  isValidRoomPassword,
  roomChannelName,
  sanitizeRoomPassword,
  type RoomAccess,
} from '../../net/room-access';
import { RoomListSection } from '../components/RoomList';
import { CopyButton } from '../components/CopyButton';
import { useModalFocus } from '../hooks/useModalFocus';
import { readEntryQuery } from '../entry-query';
import { buildRoomInviteUrl } from '../room-invite';
import {
  readRoomAccessPreference,
  saveRoomAccessPreference,
} from '../room-access-preference';
import type { Action } from '../../core/types';
import {
  createGuestSession,
  createHostSession,
  type GuestSession,
  type HostSession,
} from '../../net/session-adapters';
import type { GameSession } from '../../net/game-session';
import {
  clearHostSnapshot,
  readHostSnapshot,
  saveHostSnapshot,
  type HostSnapshot,
} from '../../net/host-snapshot';
import { PRESENCE_PING_MS, isPresenceOnline } from '../../net/presence';
import { formatNetLog, markNetLogIncident, netLog, setNetLogContext } from '../../net/net-log';
import {
  clearPlayerName,
  makeGuestName,
  normalizePlayerName,
  readPlayerName,
  savePlayerName,
} from '../player-name';
import {
  canCreateRoom,
  canJoinRoom,
  ROOM_CODE_LENGTH,
} from '../lobby-validation';
import { UI } from '../i18n/strings.zh';
import {
  readOnlineEntryAction,
  readOnlineHostHint,
  readOnlineProviderHint,
  type OnlineEntryAction,
} from '../online-entry';
import { rulesForMode } from '../game-mode';

type Status =
  | 'unconfigured'
  | 'lobby'
  | 'connecting'
  | 'room'
  | 'waiting'
  | 'game'
  | 'error';

const VIEW_SILENCE_MS = 10_000;
const SYNC_COOLDOWN_MS = 3000;
const ACTION_RETRY_MS = 1200;
/** 在线房间回合超时：超时后房主强制代打，保证牌局继续推进。 */
const ONLINE_TURN_TIMEOUT_MS = 60_000;
const ACTION_MAX_ATTEMPTS = 4;
const MAX_TRACKED_ACTIONS = 80;
const JOIN_FAIL_WINDOW_MS = 30_000;
const JOIN_FAIL_LIMIT = 3;
const JOIN_BLOCK_MS = 15_000;

const ACCESS_COPY: Record<RoomAccess, { label: string; hint: string }> = {
  public: { label: '公开房', hint: '出现在房间列表，任何人可加入' },
  password: { label: '密码房', hint: '列表可见，加入需 4-6 位数字密码（仅本次显示）' },
  private: { label: '私密房', hint: '不出现在列表，仅凭房间码邀请' },
};

export function OnlineLobby() {
  const [status, setStatus] = useState<Status>(
    isOnlineConfigured ? 'lobby' : 'unconfigured',
  );
  const [name, setName] = useState(readPlayerName);
  const [savedName, setSavedName] = useState(readPlayerName);
  const autoActionRef = useRef<OnlineEntryAction>(
    readOnlineEntryAction(window.location.search, window.location.hash),
  );
  const autoProviderRef = useRef<OnlineProvider | null>(
    readOnlineProviderHint(window.location.search, window.location.hash),
  );
  const autoHostRef = useRef<string | null>(
    readOnlineHostHint(window.location.search, window.location.hash),
  );
  const autoHandledRef = useRef(false);
  const [joinCode, setJoinCode] = useState(() => {
    try {
      const searchCode = new URLSearchParams(window.location.search).get('code');
      if (searchCode) {
        return searchCode;
      }
      const hash = window.location.hash;
      const queryIndex = hash.indexOf('?');
      if (queryIndex >= 0) {
        return new URLSearchParams(hash.slice(queryIndex + 1)).get('code') ?? '';
      }
      return '';
    } catch (error) {
      return '';
    }
  });
  const [code, setCode] = useState('');
  const [extraMode, setExtraMode] = useState(false);
  const extraModeRef = useRef(extraMode);
  extraModeRef.current = extraMode;
  const [players, setPlayers] = useState<OnlinePlayer[]>([]);
  const [isHost, setIsHost] = useState(false);
  const [session, setSession] = useState<GameSession | null>(null);
  const [recoveryKey, setRecoveryKey] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [connectingNotice, setConnectingNotice] = useState('正在连接在线服务…');
  const [provider, setProvider] = useState<OnlineProvider | null>(null);
  const [gameNotice, setGameNotice] = useState<{ id: number; text: string } | null>(
    null,
  );
  const [savedRoom, setSavedRoom] = useState<{
    roomId: string;
    clientId: string;
    name: string;
    provider?: OnlineProvider;
    hostClientId?: string;
    access?: RoomAccess;
    channelKey?: string;
  } | null>(null);
  const [savedHost, setSavedHost] = useState<HostSnapshot | null>(null);
  const [hostOnline, setHostOnline] = useState(true);
  const [onlineRooms, setOnlineRooms] = useState<RoomSummary[]>([]);
  const [onlineRoomsLoading, setOnlineRoomsLoading] = useState(true);
  const [onlineRoomsError, setOnlineRoomsError] = useState('');
  const [roomAccess, setRoomAccess] = useState<RoomAccess>(readRoomAccessPreference);
  const [roomPassword, setRoomPassword] = useState('');
  const [currentAccess, setCurrentAccess] = useState<RoomAccess>('public');
  const [createdPassword, setCreatedPassword] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [joinPasswordOpen, setJoinPasswordOpen] = useState(
    () =>
      readEntryQuery(window.location.search, window.location.hash).access === 'password',
  );
  const [joinPrompt, setJoinPrompt] = useState<RoomSummary | null>(null);
  const [joinPromptPassword, setJoinPromptPassword] = useState('');
  const [joinPromptError, setJoinPromptError] = useState('');

  useEffect(() => {
    const onIncident = (event: Event) => {
      const detail = (event as CustomEvent<{ kind?: string }>).detail;
      const text =
        '检测到联机异常，诊断日志已自动记录。如仍卡住，请点右上角 ⋯ 复制日志反馈。';
      setGameNotice((previous) => ({
        id: (previous?.id ?? 0) + 1,
        text,
      }));
      netLog('room', 'incident:notice', { kind: detail?.kind });
    };
    window.addEventListener('ssap:incident', onIncident);
    return () => window.removeEventListener('ssap:incident', onIncident);
  }, []);

  const clientRef = useRef<OnlineClient | null>(null);
  const hostRef = useRef<HostSession | null>(null);
  const guestRef = useRef<GuestSession | null>(null);
  const playersRef = useRef<OnlinePlayer[]>([]);
  const hostPlayersRef = useRef<OnlinePlayer[]>([]);
  const isHostRef = useRef(false);
  const startedRef = useRef(false);
  const welcomeRef = useRef(false);
  const providerRef = useRef<OnlineProvider | null>(null);
  const hostIdRef = useRef('');
  const directGuestsRef = useRef(new Set<string>());
  const hostUnsubRef = useRef<(() => void) | null>(null);
  const directoryRef = useRef<OnlineDirectory | null>(null);
  const directoryConnectRef = useRef<Promise<OnlineDirectory> | null>(null);
  const directoryCloseRef = useRef<Promise<void> | null>(null);
  const accessRef = useRef<RoomAccess>('public');
  const channelKeyRef = useRef<string | undefined>(undefined);
  const closedRoomsRef = useRef(new Map<string, number>());
  const joinFailsRef = useRef(
    new Map<string, { count: number; lastAt: number; until: number }>(),
  );
  const joinPromptRef = useRef<RoomSummary | null>(null);
  const joinPromptPanelRef = useRef<HTMLDivElement>(null);
  const lobbyAnnounceTimerRef = useRef<number | null>(null);
  const presenceRef = useRef(
    new Map<string, { seat: number; lastSeen: number; connected: boolean }>(),
  );
  const hostPingTimerRef = useRef<number | null>(null);
  const presenceTimerRef = useRef<number | null>(null);
  const guestHostSeenRef = useRef(0);
  const hostOnlineRef = useRef(true);
  const heartbeatRef = useRef<number | null>(null);
  const autoRestoreRef = useRef(false);
  const lastViewAtRef = useRef(0);
  const lastSyncAtRef = useRef(0);
  const actionSeqRef = useRef(0);
  const pendingActionsRef = useRef(
    new Map<
      string,
      { action: Action; attempts: number; lastSentAt: number; turnId?: number }
    >(),
  );
  const processedActionsRef = useRef(new Map<string, string[]>());
  const viewChunksRef = useRef(
    new Map<
      string,
      { chunks: OnlineViewChunkPayload[]; updatedAt: number; repairTimer?: number }
    >(),
  );
  const ackSyncTimerRef = useRef<number | null>(null);
  const viewSilenceIncidentRef = useRef(false);

  const setHostOnlineState = (value: boolean, reason: string) => {
    if (hostOnlineRef.current === value) {
      return;
    }
    hostOnlineRef.current = value;
    netLog(
      'room',
      value ? 'host:online' : 'host:offline',
      { reason },
      value ? 'info' : 'warn',
    );
    if (!value) {
      markNetLogIncident('host-offline', { reason });
    }
    setHostOnline(value);
  };

  const closeJoinPrompt = useCallback(() => {
    joinPromptRef.current = null;
    setJoinPrompt(null);
    setJoinPromptPassword('');
    setJoinPromptError('');
  }, []);

  const openJoinPrompt = (room: RoomSummary) => {
    joinPromptRef.current = room;
    setJoinPrompt(room);
    setJoinPromptPassword('');
    setJoinPromptError('');
  };

  useModalFocus(
    joinPromptPanelRef,
    closeJoinPrompt,
    '#join-password',
    Boolean(joinPrompt) && status === 'lobby',
  );

  const joinBlockRemaining = (roomId: string): number => {
    const entry = joinFailsRef.current.get(roomId);
    return entry && entry.until > Date.now() ? entry.until - Date.now() : 0;
  };

  const recordJoinFailure = (roomId: string) => {
    const now = Date.now();
    const previous = joinFailsRef.current.get(roomId);
    const count =
      previous && now - previous.lastAt <= JOIN_FAIL_WINDOW_MS ? previous.count + 1 : 1;
    joinFailsRef.current.set(roomId, {
      count,
      lastAt: now,
      until: count >= JOIN_FAIL_LIMIT ? now + JOIN_BLOCK_MS : 0,
    });
  };

  const stopHostPresence = () => {
    if (hostPingTimerRef.current !== null) {
      window.clearInterval(hostPingTimerRef.current);
      hostPingTimerRef.current = null;
    }
    if (presenceTimerRef.current !== null) {
      window.clearInterval(presenceTimerRef.current);
      presenceTimerRef.current = null;
    }
    presenceRef.current.clear();
  };

  const markPresence = (clientId: string) => {
    const info =
      presenceRef.current.get(clientId) ??
      (() => {
        const player = hostPlayersRef.current.find((item) => item.clientId === clientId);
        if (!player) {
          return null;
        }
        const created = { seat: player.seat, lastSeen: 0, connected: true };
        presenceRef.current.set(clientId, created);
        return created;
      })();
    if (!info) {
      return;
    }
    info.lastSeen = Date.now();
    info.connected = true;
    hostRef.current?.setConnected(info.seat, true);
  };

  const startHostPresence = (players: OnlinePlayer[]) => {
    stopHostPresence();
    const now = Date.now();
    for (const player of players) {
      if (player.seat === 0) {
        continue;
      }
      presenceRef.current.set(player.clientId, {
        seat: player.seat,
        lastSeen: now,
        connected: true,
      });
      hostRef.current?.setConnected(player.seat, true);
    }
    const ping = () => {
      if (isHostRef.current && startedRef.current) {
        const hostView = hostRef.current?.getView();
        netLog(
          'room',
          'ping:send',
          { rev: hostView?.rev, epoch: hostView?.epoch, peers: presenceRef.current.size },
          'debug',
        );
        clientRef.current?.send('ping', {
          t: Date.now(),
          rev: hostView?.rev,
          epoch: hostView?.epoch,
        });
      }
    };
    ping();
    const pingInterval = clientRef.current?.provider === 'tencent' ? 15_000 : PRESENCE_PING_MS;
    hostPingTimerRef.current = window.setInterval(ping, pingInterval);
    presenceTimerRef.current = window.setInterval(() => {
      if (!isHostRef.current || !startedRef.current) {
        return;
      }
      const timestamp = Date.now();
      for (const [clientId, info] of presenceRef.current) {
        const online = isPresenceOnline(info.lastSeen, timestamp);
        if (online !== info.connected) {
          info.connected = online;
          netLog(
            'room',
            'presence:change',
            {
              clientId,
              seat: info.seat,
              connected: online,
              silentMs: timestamp - info.lastSeen,
            },
            online ? 'info' : 'warn',
          );
          hostRef.current?.setConnected(info.seat, online);
        }
      }
    }, 5000);
  };

  const attachHostPersistence = (
    host: HostSession,
    players: OnlinePlayer[],
    meta: {
      roomId: string;
      hostName: string;
      hostClientId: string;
      provider: OnlineProvider;
      access: RoomAccess;
      channelKey?: string;
    },
  ) => {
    hostUnsubRef.current?.();
    const persist = () => {
      saveHostSnapshot({
        v: 1,
        kind: 'online',
        roomId: meta.roomId,
        hostName: meta.hostName,
        hostClientId: meta.hostClientId,
        provider: meta.provider,
        access: meta.access,
        channelKey: meta.channelKey,
        players: players.map((player) => ({
          clientId: player.clientId,
          name: player.name,
          seat: player.seat,
        })),
        gameState: host.exportState(),
        savedAt: Date.now(),
      });
    };
    persist();
    hostUnsubRef.current = host.subscribe(persist);
  };

  const guestChannelFor = (client: OnlineClient, clientId: string) =>
    onlineGuestDeliveryChannel(
      client.channel,
      clientId,
      directGuestsRef.current.has(clientId),
    );

  const sendToGuest = (
    client: OnlineClient,
    clientId: string,
    type: OnlineType,
    payload: unknown,
    qos: 0 | 1 = 1,
  ) => {
    client.sendOn(guestChannelFor(client, clientId), type, payload, clientId, {
      qos,
    });
  };

  const sendViewPayload = (
    client: OnlineClient,
    clientId: string,
    payload: OnlineViewPayload,
    qos: 0 | 1 = 1,
    mode: 'update' | 'snapshot' = 'update',
  ) => {
    const targetChannel = guestChannelFor(client, clientId);
    const outgoing: OnlineViewPayload = { ...payload, mode };
    const chunks = splitOnlineView(outgoing);
    if (!chunks) {
      client.sendOn(targetChannel, 'view', outgoing, clientId, { qos });
      return;
    }
    for (const [index, chunk] of chunks.entries()) {
      if (index === 0) {
        client.sendOn(targetChannel, 'view-chunk', chunk, clientId, { qos });
      } else {
        // 避免一次同步爆发十几条 QoS1 消息；分片顺序由 viewId/index 重组。
        window.setTimeout(() => {
          client.sendOn(targetChannel, 'view-chunk', chunk, clientId, { qos });
        }, index * 35);
      }
    }
  };

  const sendSeatView = (
    client: OnlineClient,
    clientId: string,
    seat: number,
    qos: 0 | 1 = 1,
    mode: 'update' | 'snapshot' = 'update',
  ) => {
    const seatView = hostRef.current?.getSeatView(seat);
    if (!seatView) {
      return;
    }
    sendViewPayload(
      client,
      clientId,
      makeOnlineViewPayload(seatView.publicState, seatView.privateState, {
        rev: seatView.rev,
        epoch: seatView.epoch,
        turnId: seatView.turnId,
      }),
      qos,
      mode,
    );
  };

  const requestSync = (force = false, reason = 'manual') => {
    if (!startedRef.current || isHostRef.current) {
      return;
    }
    const client = clientRef.current;
    const hostId = hostIdRef.current;
    if (!client || !hostId) {
      netLog(
        'room',
        'sync:skip',
        {
          reason: 'not-ready',
          cause: reason,
          hasClient: Boolean(client),
          hasHost: Boolean(hostId),
        },
        'warn',
      );
      return;
    }
    const now = Date.now();
    if (!force && now - lastSyncAtRef.current < SYNC_COOLDOWN_MS) {
      netLog('room', 'sync:skip', { reason: 'cooldown', cause: reason }, 'debug');
      return;
    }
    lastSyncAtRef.current = now;
    netLog('room', 'sync:send', { cause: reason, force });
    client.send('sync', {}, hostId, { qos: 1 });
  };

  const applyViewPayload = (payload: OnlineViewPayload, from: string) => {
    netLog(
      'room',
      'view:apply',
      {
        from,
        rev: payload.rev,
        epoch: payload.epoch,
        turnId: payload.turnId,
        mode: payload.mode,
        round: payload.publicState.round,
        currentSeat: payload.publicState.currentSeat,
      },
      'debug',
    );
    if (!hostIdRef.current) {
      hostIdRef.current = from;
    }
    startedRef.current = true;
    guestHostSeenRef.current = Date.now();
    setHostOnlineState(true, 'view');
    lastViewAtRef.current = Date.now();
    viewSilenceIncidentRef.current = false;
    setNetLogContext({
      role: isHostRef.current ? 'host' : 'guest',
      room: code,
      provider: providerRef.current ?? undefined,
      rev: payload.rev,
      turnId: payload.turnId,
    });
    if (guestRef.current) {
      const previousRev = guestRef.current.getView().rev;
      const applied = guestRef.current.applyView(
        payload.publicState,
        payload.privateState,
        {
          rev: payload.rev,
          epoch: payload.epoch,
          turnId: payload.turnId,
          mode: payload.mode,
        },
      );
          if (!applied) {
            netLog(
              'room',
              'view:drop',
              {
                reason: 'stale',
                rev: payload.rev,
                epoch: payload.epoch,
                localRev: previousRev,
                localEpoch: guestRef.current.getView().epoch,
              },
              'warn',
            );
            if (payload.mode === 'snapshot') {
              markNetLogIncident('view-stale', {
                rev: payload.rev,
                localRev: previousRev,
                epoch: payload.epoch,
              });
            }
          } else if (payload.mode === 'snapshot' && payload.rev === previousRev) {
        // 同版本强制快照说明本地 UI 可能已经跑偏，重挂载以清空抽牌等临时状态。
        netLog(
          'room',
          'view:recover',
          { rev: payload.rev, turnId: payload.turnId },
          'info',
        );
        setRecoveryKey((value) => value + 1);
      }
      if (!isHostRef.current) {
        setStatus('game');
      }
      return;
    }
    const guest = createGuestSession({
      initialView: {
        publicState: payload.publicState,
        privateState: payload.privateState,
        rev: payload.rev,
        epoch: payload.epoch,
        turnId: payload.turnId,
      },
      sendAction: sendGuestAction,
    });
    guestRef.current = guest;
    setSession(guest);
    setStatus('game');
  };

  const sendGuestAction = (action: Action) => {
    const client = clientRef.current;
    const hostId = hostIdRef.current;
    if (!client || !hostId) {
      netLog(
        'room',
        'action:drop',
        {
          reason: 'not-ready',
          kind: action.kind,
          hasClient: Boolean(client),
          hasHost: Boolean(hostId),
        },
        'warn',
      );
      return;
    }
    actionSeqRef.current += 1;
    const actionId = `${client.clientId}-${Date.now().toString(36)}-${actionSeqRef.current}`;
    const turnId = guestRef.current?.getView().turnId;
    pendingActionsRef.current.set(actionId, {
      action,
      attempts: 1,
      lastSentAt: Date.now(),
      turnId,
    });
    netLog('room', 'action:send', {
      actionId,
      kind: action.kind,
      hostId,
      turnId,
    });
    client.send(
      'action',
      { kind: 'action', action, actionId, turnId },
      hostId,
      { qos: 1 },
    );
  };

  const closeDirectory = () => {
    if (directoryCloseRef.current) {
      return directoryCloseRef.current;
    }
    const pending = directoryConnectRef.current;
    directoryConnectRef.current = null;
    const directory = directoryRef.current;
    directoryRef.current = null;
    const closing = (async () => {
      if (pending) {
        try {
          const resolved = await pending;
          await resolved.close();
        } catch (error) {
          // 连接失败时无需清理
        }
      }
      if (directory) {
        await directory.close();
      }
    })();
    directoryCloseRef.current = closing.finally(() => {
      directoryCloseRef.current = null;
    });
    return directoryCloseRef.current;
  };

  const handleLobbyMessage = (message: OnlineLobbyMessage) => {
    if (message.kind === 'closed') {
      closedRoomsRef.current.set(message.roomId, message.ts);
      setOnlineRooms((previous) =>
        previous.filter((room) => room.roomId !== message.roomId),
      );
      return;
    }
    const closedAt = closedRoomsRef.current.get(message.roomId);
    if (closedAt !== undefined && message.ts <= closedAt) {
      return;
    }
    const room: RoomSummary = {
      roomId: message.roomId,
      hostName: message.hostName,
      players: message.players,
      capacity: message.capacity,
      started: message.started,
      joinable: !message.started && message.players < message.capacity,
      access: message.access ?? 'public',
      updatedAt: message.ts,
      // TTL 用本机接收时间，排序仍用房主活动时间，避免时钟偏差或迟到消息覆盖新状态。
      seenAt: Date.now(),
    };
    setOnlineRooms((previous) => mergeRoomSummaries(previous, [room]));
  };

  const announceLobby = () => {
    const client = clientRef.current;
    if (
      !client ||
      providerRef.current === 'tencent' ||
      !isHostRef.current ||
      accessRef.current === 'private' ||
      startedRef.current
    ) {
      return;
    }
    const host = playersRef.current.find((player) => player.seat === 0) ?? playersRef.current[0];
    client.publishLobby({
      kind: 'room',
      roomId: client.roomId,
      hostName: host?.name || name.trim() || '房主',
      players: playersRef.current.length,
      capacity: 4,
      started: false,
      access: accessRef.current,
      ts: Date.now(),
    });
  };

  const stopLobbyAnnounce = (closeRoom = false) => {
    if (lobbyAnnounceTimerRef.current !== null) {
      window.clearInterval(lobbyAnnounceTimerRef.current);
      lobbyAnnounceTimerRef.current = null;
    }
    if (closeRoom) {
      const client = clientRef.current;
      if (
        client &&
        providerRef.current !== 'tencent' &&
        isHostRef.current &&
        accessRef.current !== 'private'
      ) {
        client.publishLobby({ kind: 'closed', roomId: client.roomId, ts: Date.now() });
      }
    }
  };

  const startLobbyAnnounce = () => {
    stopLobbyAnnounce(false);
    if (providerRef.current === 'tencent') {
      setMessage(
        '当前使用腾讯云 IM 备用通道；备用房不会出现在公共房间列表，请用邀请链接或房间码邀请。',
      );
      return;
    }
    if (accessRef.current === 'private') {
      return;
    }
    announceLobby();
    lobbyAnnounceTimerRef.current = window.setInterval(
      announceLobby,
      LOBBY_HEARTBEAT_MS,
    );
  };

  const handleMessage = (msg: OnlineEnvelope) => {
    const client = clientRef.current;
    if (!client) {
      return;
    }
    const fromKnownHost = !hostIdRef.current || msg.from === hostIdRef.current;
    switch (msg.type) {
      case 'hello': {
        if (!isHostRef.current) {
          return;
        }
        const payload = msg.payload as {
          name?: string;
          direct?: boolean;
          channelKey?: string;
        };
        netLog('room', 'hello:recv', {
          from: msg.from,
          direct: Boolean(payload.direct),
          started: startedRef.current,
          players: playersRef.current.length,
        });
        if (
          client.provider === 'tencent' &&
          channelKeyRef.current &&
          payload.channelKey !== channelKeyRef.current
        ) {
          netLog('room', 'hello:reject', { from: msg.from, reason: 'password' }, 'warn');
          sendToGuest(
            client,
            msg.from,
            'reject',
            { message: '房间密码不正确' },
            1,
          );
          return;
        }
        if (payload.direct) {
          directGuestsRef.current.add(msg.from);
        } else {
          directGuestsRef.current.delete(msg.from);
        }
        const existing = playersRef.current.find(
          (player) => player.clientId === msg.from,
        );
        if (startedRef.current) {
          if (existing) {
            markPresence(msg.from);
            sendToGuest(
              client,
              msg.from,
              'welcome',
              {
                seat: existing.seat,
                players: playersRef.current,
                started: true,
                hostId: client.clientId,
                access: accessRef.current,
              },
              1,
            );
            sendSeatView(client, msg.from, existing.seat, 1, 'snapshot');
            return;
          }
          netLog('room', 'hello:reject', { from: msg.from, reason: 'started' }, 'warn');
          sendToGuest(client, msg.from, 'reject', { message: '房间已开局' }, 1);
          return;
        }
        if (existing) {
          netLog('room', 'hello:reconnect', {
            from: msg.from,
            seat: existing.seat,
          });
          sendToGuest(
            client,
            msg.from,
            'welcome',
            {
              seat: existing.seat,
              players: playersRef.current,
              started: false,
              hostId: client.clientId,
              access: accessRef.current,
            },
            1,
          );
          client.send('room', { players: playersRef.current, started: false });
          return;
        }
        const seat = nextSeat(playersRef.current);
        if (seat < 0) {
          netLog('room', 'hello:reject', { from: msg.from, reason: 'full' }, 'warn');
          sendToGuest(client, msg.from, 'reject', { message: '房间已满' }, 1);
          return;
        }
        netLog('room', 'hello:join', { from: msg.from, seat });
        const next = [
          ...playersRef.current,
          { clientId: msg.from, name: payload.name || '玩家', seat },
        ].sort((left, right) => left.seat - right.seat);
        playersRef.current = next;
        setPlayers(next);
        announceLobby();
        sendToGuest(
          client,
          msg.from,
          'welcome',
          {
            seat,
            players: next,
            started: false,
            hostId: client.clientId,
            access: accessRef.current,
          },
          1,
        );
        client.send('room', { players: next, started: false });
        return;
      }
      case 'welcome': {
        if (isHostRef.current || !fromKnownHost) {
          return;
        }
        const payload = msg.payload as {
          players: OnlinePlayer[];
          started: boolean;
          hostId: string;
          access?: RoomAccess;
        };
        netLog('room', 'welcome:recv', {
          from: msg.from,
          started: payload.started,
          players: payload.players.length,
          hostId: payload.hostId,
        });
        welcomeRef.current = true;
        startedRef.current = payload.started;
        hostIdRef.current = payload.hostId;
        playersRef.current = payload.players;
        setPlayers(payload.players);
        setSavedRoom(null);
        joinFailsRef.current.delete(msg.roomId);
        closeJoinPrompt();
        accessRef.current = isRoomAccess(payload.access) ? payload.access : 'public';
        setCurrentAccess(accessRef.current);
        guestHostSeenRef.current = Date.now();
        setHostOnlineState(true, 'welcome');
        try {
          const self = payload.players.find(
            (player) => player.clientId === client.clientId,
          );
          sessionStorage.setItem(
            'ssap.online',
            JSON.stringify({
              roomId: msg.roomId,
              clientId: client.clientId,
              name: self?.name ?? (name.trim() || '玩家'),
              provider: client.provider,
              hostClientId: payload.hostId,
              access: accessRef.current,
              channelKey: channelKeyRef.current,
            }),
          );
        } catch (error) {
          // 恢复信息不可写时忽略
        }
        setStatus(payload.started && guestRef.current ? 'game' : payload.started ? 'waiting' : 'room');
        return;
      }
      case 'room': {
        if (isHostRef.current || !fromKnownHost) {
          return;
        }
        const payload = msg.payload as {
          players: OnlinePlayer[];
          started: boolean;
        };
        playersRef.current = payload.players;
        setPlayers(payload.players);
        return;
      }
      case 'start': {
        if (isHostRef.current || !fromKnownHost) {
          return;
        }
        const payload = msg.payload as { players: OnlinePlayer[] };
        playersRef.current = payload.players;
        setPlayers(payload.players);
        if (!isHostRef.current) {
          // start 是 qos0 状态广播，可能晚于开局视图到达；不要用旧状态覆盖已进入的对局。
          setStatus(guestRef.current ? 'game' : 'waiting');
        }
        return;
      }
      case 'view': {
        if (isHostRef.current || !fromKnownHost) {
          return;
        }
        const payload = msg.payload as OnlineRelay | null;
        if (!payload || typeof payload !== 'object' || payload.kind !== 'view') {
          return;
        }
        applyViewPayload(payload, msg.from);
        return;
      }
      case 'view-chunk': {
        if (isHostRef.current || !fromKnownHost) {
          return;
        }
        const payload = msg.payload as OnlineViewChunkPayload | null;
        if (
          !payload ||
          typeof payload.viewId !== 'string' ||
          typeof payload.chunk !== 'string' ||
          !Number.isInteger(payload.index) ||
          !Number.isInteger(payload.total) ||
          payload.total < 1 ||
          payload.total > 20 ||
          payload.index < 0 ||
          payload.index >= payload.total
        ) {
          return;
        }
        const now = Date.now();
        for (const [id, buffer] of viewChunksRef.current) {
          if (now - buffer.updatedAt > 15_000) {
            viewChunksRef.current.delete(id);
          }
        }
        let buffer = viewChunksRef.current.get(payload.viewId);
        if (!buffer || buffer.chunks.length !== payload.total) {
          if (buffer?.repairTimer !== undefined) {
            window.clearTimeout(buffer.repairTimer);
          }
          buffer = { chunks: new Array(payload.total), updatedAt: now };
          viewChunksRef.current.set(payload.viewId, buffer);
        }
        buffer.chunks[payload.index] = payload;
        buffer.updatedAt = now;
        if (buffer.chunks.filter(Boolean).length !== payload.total) {
          if (buffer.repairTimer === undefined) {
            buffer.repairTimer = window.setTimeout(() => {
              const current = viewChunksRef.current.get(payload.viewId);
              if (
                !current ||
                current.chunks.filter(Boolean).length === current.chunks.length
              ) {
                return;
              }
              if (current.repairTimer !== undefined) {
                current.repairTimer = undefined;
              }
              viewChunksRef.current.delete(payload.viewId);
              requestSync(true, 'chunk-timeout');
            }, 1500);
          }
          return;
        }
        if (buffer.repairTimer !== undefined) {
          window.clearTimeout(buffer.repairTimer);
          buffer.repairTimer = undefined;
        }
        viewChunksRef.current.delete(payload.viewId);
        const assembled = joinOnlineViewChunks(buffer.chunks);
        if (!assembled) {
          return;
        }
        applyViewPayload(assembled, msg.from);
        return;
      }
      case 'action': {
        const payload = msg.payload as OnlineRelay | null;
        if (
          !isHostRef.current ||
          !payload ||
          typeof payload !== 'object' ||
          payload.kind !== 'action'
        ) {
          if (isHostRef.current) {
            netLog('room', 'action:drop', {
              from: msg.from,
              reason: 'invalid-payload',
            }, 'warn');
          }
          return;
        }
        const sender = hostPlayersRef.current.find(
          (player) => player.clientId === msg.from,
        );
        if (!sender || !hostRef.current) {
          netLog(
            'room',
            'action:drop',
            {
              from: msg.from,
              reason: !sender ? 'unknown-sender' : 'host-not-ready',
            },
            'warn',
          );
          return;
        }
        markPresence(msg.from);
        const actionId =
          typeof payload.actionId === 'string' ? payload.actionId : null;
        if (actionId) {
          const processed = processedActionsRef.current.get(msg.from) ?? [];
          if (processed.includes(actionId)) {
            netLog('room', 'action:duplicate', {
              from: msg.from,
              actionId,
              seat: sender.seat,
            });
            const seatView = hostRef.current?.getSeatView(sender.seat);
            sendToGuest(
              client,
              msg.from,
              'ack',
              {
                kind: 'ack',
                actionId,
                ok: true,
                rev: seatView?.rev,
                epoch: seatView?.epoch,
                turnId: seatView?.turnId,
              },
              1,
            );
            // 重试说明上一次视图可能丢了，补发该座位当前快照。
            sendSeatView(client, msg.from, sender.seat, 1, 'snapshot');
            return;
          }
        }
        const expectedTurnId = hostRef.current.getView().turnId;
        const incomingTurnId = payload.turnId;
        if (
          typeof incomingTurnId === 'number' &&
          typeof expectedTurnId === 'number' &&
          incomingTurnId !== expectedTurnId
        ) {
          const seatView = hostRef.current.getSeatView(sender.seat);
          netLog(
            'room',
            'action:stale',
            {
              from: msg.from,
              seat: sender.seat,
              actionId,
              kind: payload.action.kind,
              turnId: incomingTurnId,
              expectedTurnId,
            },
            'warn',
          );
          markNetLogIncident('stale-action', {
            actionId,
            kind: payload.action.kind,
            turnId: incomingTurnId,
            expectedTurnId,
          });
          if (actionId) {
            sendToGuest(
              client,
              msg.from,
              'ack',
              {
                kind: 'ack',
                actionId,
                ok: false,
                error: 'stale turn',
                rev: seatView?.rev,
                epoch: seatView?.epoch,
                turnId: expectedTurnId,
              },
              1,
            );
          }
          sendSeatView(client, msg.from, sender.seat, 1, 'snapshot');
          return;
        }
        if (actionId) {
          const processed = processedActionsRef.current.get(msg.from) ?? [];
          processed.push(actionId);
          if (processed.length > MAX_TRACKED_ACTIONS) {
            processed.shift();
          }
          processedActionsRef.current.set(msg.from, processed);
        }
        const result = hostRef.current.receiveAction(sender.seat, payload.action);
        netLog(
          'room',
          'action:apply',
          {
            from: msg.from,
            seat: sender.seat,
            actionId,
            kind: payload.action.kind,
            ok: !result?.error,
            error: result?.error,
          },
          result?.error ? 'warn' : 'info',
        );
        if (actionId) {
          const seatView = hostRef.current.getSeatView(sender.seat);
          sendToGuest(
            client,
            msg.from,
            'ack',
            {
              kind: 'ack',
              actionId,
              ok: !result?.error,
              error: result?.error,
              rev: seatView?.rev,
              epoch: seatView?.epoch,
              turnId: seatView?.turnId,
            },
            1,
          );
        }
        if (result?.error) {
          sendSeatView(client, msg.from, sender.seat, 1, 'snapshot');
        }
        return;
      }
      case 'ack': {
        if (!fromKnownHost) {
          netLog(
            'room',
            'ack:drop',
            { from: msg.from, reason: 'unknown-host' },
            'warn',
          );
          return;
        }
        const payload = msg.payload as OnlineAckPayload | null;
        if (!payload || typeof payload.actionId !== 'string') {
          netLog('room', 'ack:drop', { from: msg.from, reason: 'invalid' }, 'warn');
          return;
        }
        const known = pendingActionsRef.current.has(payload.actionId);
        netLog(
          'room',
          'ack:recv',
          {
            actionId: payload.actionId,
            ok: payload.ok,
            error: payload.error,
            rev: payload.rev,
            epoch: payload.epoch,
            turnId: payload.turnId,
            known,
          },
          payload.ok ? 'debug' : 'warn',
        );
        pendingActionsRef.current.delete(payload.actionId);
        const view = guestRef.current?.getView();
        const behind =
          payload.rev !== undefined &&
          (!view ||
            payload.epoch !== view.epoch ||
            payload.rev > (view.rev ?? Number.NEGATIVE_INFINITY));
        if (!payload.ok) {
          const text = '操作未生效，正在重新同步对局…';
          markNetLogIncident('action-rejected', {
            actionId: payload.actionId,
            error: payload.error,
            rev: payload.rev,
            turnId: payload.turnId,
          });
          setError(text);
          setGameNotice((previous) => ({ id: (previous?.id ?? 0) + 1, text }));
          requestSync(true, 'action-rejected');
          return;
        }
        if (!behind) {
          return;
        }
        const ackRev = payload.rev as number;
        const ackEpoch = payload.epoch;
        // ack 常比视图先到：给视图一个短暂窗口，只有确认落后才发 sync，避免无谓消耗消息额度。
        if (ackSyncTimerRef.current !== null) {
          window.clearTimeout(ackSyncTimerRef.current);
        }
        ackSyncTimerRef.current = window.setTimeout(() => {
          ackSyncTimerRef.current = null;
          const current = guestRef.current?.getView();
          const stillBehind =
            !current ||
            ackEpoch !== current.epoch ||
            ackRev > (current.rev ?? Number.NEGATIVE_INFINITY);
          if (stillBehind) {
            requestSync(false, 'ack-behind');
          }
        }, 500);
        return;
      }
      case 'sync': {
        if (!isHostRef.current || !startedRef.current) {
          return;
        }
        const sender = hostPlayersRef.current.find(
          (player) => player.clientId === msg.from,
        );
        if (!sender) {
          netLog(
            'room',
            'sync:drop',
            { from: msg.from, reason: 'unknown-sender' },
            'warn',
          );
          return;
        }
        netLog('room', 'sync:recv', { from: msg.from, seat: sender.seat });
        markPresence(msg.from);
        sendSeatView(client, msg.from, sender.seat, 1, 'snapshot');
        return;
      }
      case 'ping': {
        if (isHostRef.current || !fromKnownHost) {
          if (!isHostRef.current) {
            netLog(
              'room',
              'ping:drop',
              { from: msg.from, reason: 'unknown-host' },
              'warn',
            );
          }
          return;
        }
        netLog('room', 'ping:recv', { rev: (msg.payload as { rev?: number } | null)?.rev }, 'debug');
        guestHostSeenRef.current = Date.now();
        setHostOnlineState(true, 'ping');
        lastViewAtRef.current = Date.now();
        const guestView = guestRef.current?.getView();
        const payload = msg.payload as { rev?: number; epoch?: string } | null;
        const behind =
          payload?.rev !== undefined &&
          (payload.epoch !== guestView?.epoch ||
            payload.rev > (guestView?.rev ?? Number.NEGATIVE_INFINITY));
        if (behind) {
          requestSync(false, 'ping-behind');
        }
        client.send(
          'pong',
          {
            t: Date.now(),
            rev: guestView?.rev,
            epoch: guestView?.epoch,
          },
          msg.from,
        );
        return;
      }
      case 'pong': {
        if (!isHostRef.current || !startedRef.current || !hostRef.current) {
          return;
        }
        markPresence(msg.from);
        const sender = hostPlayersRef.current.find(
          (player) => player.clientId === msg.from,
        );
        if (!sender) {
          return;
        }
        const seatView = hostRef.current.getSeatView(sender.seat);
        if (!seatView) {
          return;
        }
        const payload = msg.payload as { rev?: number; epoch?: string } | null;
        const behind =
          !payload ||
          payload.epoch !== seatView.epoch ||
          (payload.rev ?? -1) < (seatView.rev ?? 0);
        netLog(
          'room',
          'pong:recv',
          { from: msg.from, seat: sender.seat, behind },
          'debug',
        );
        if (behind) {
          sendSeatView(client, msg.from, sender.seat, 1, 'snapshot');
        }
        return;
      }
      case 'reject': {
        if (isHostRef.current || !fromKnownHost) {
          return;
        }
        const payload = msg.payload as { message: string };
        netLog('room', 'reject:recv', { from: msg.from, message: payload.message }, 'warn');
        setError(payload.message);
        return;
      }
      case 'leave': {
        if (!isHostRef.current) {
          return;
        }
        const existing = playersRef.current.find((player) => player.clientId === msg.from);
        netLog('room', 'leave:recv', {
          from: msg.from,
          started: startedRef.current,
          seat: existing?.seat,
        });
        if (startedRef.current) {
          if (existing) {
            presenceRef.current.delete(msg.from);
            hostRef.current?.setConnected(existing.seat, false);
          }
          directGuestsRef.current.delete(msg.from);
          return;
        }
        directGuestsRef.current.delete(msg.from);
        const next = playersRef.current.filter(
          (player) => player.clientId !== msg.from,
        );
        playersRef.current = next;
        setPlayers(next);
        announceLobby();
        client.send('room', { players: next, started: false });
        return;
      }
      case 'host-left': {
        if (isHostRef.current || !fromKnownHost) {
          return;
        }
        netLog('room', 'host-left', { from: msg.from }, 'warn');
        setError('房主已离开，房间结束');
        setStatus('lobby');
        stopHostPresence();
        if (heartbeatRef.current !== null) {
          window.clearInterval(heartbeatRef.current);
          heartbeatRef.current = null;
        }
        hostUnsubRef.current?.();
        hostUnsubRef.current = null;
        pendingActionsRef.current.clear();
        processedActionsRef.current.clear();
        viewChunksRef.current.clear();
        startedRef.current = false;
        guestRef.current = null;
        hostRef.current?.dispose();
        hostRef.current = null;
        directGuestsRef.current.clear();
        setSession(null);
        playersRef.current = [];
        hostPlayersRef.current = [];
        setPlayers([]);
        try {
          sessionStorage.removeItem('ssap.online');
        } catch (error) {
          // 清理失败忽略
        }
        setSavedRoom(null);
        clientRef.current?.leave();
        clientRef.current = null;
        return;
      }
      default:
        return;
    }
  };

  const connectRoom = async (
    roomCode: string,
    host: boolean,
    options?: {
      clientId?: string;
      reconnect?: boolean;
      name?: string;
      restoreHost?: HostSnapshot;
      access?: RoomAccess;
      password?: string;
      channelKey?: string;
      provider?: OnlineProvider;
      hostClientId?: string;
      fallbackProvider?: OnlineProvider;
      notice?: string;
    },
  ) => {
    const selectedProvider =
      options?.provider ?? (isGoEasyConfigured ? 'goeasy' : 'tencent');
    const hostClientId =
      selectedProvider === 'tencent'
        ? options?.hostClientId ?? tencentHostClientId(roomCode)
        : undefined;
    const password = sanitizeRoomPassword(options?.password ?? '');
    const nextAccess =
      options?.access ?? options?.restoreHost?.access ?? (host ? roomAccess : 'public');
    const channelKey =
      options?.channelKey ??
      options?.restoreHost?.channelKey ??
      (nextAccess === 'password' && password
        ? channelKeyForAccess(roomCode, nextAccess, password)
        : undefined);
    if (host && nextAccess === 'password' && !channelKey) {
      setError('密码房需要 4-6 位数字密码');
      setStatus('lobby');
      return;
    }
    if (options?.restoreHost && nextAccess === 'password' && !channelKey) {
      setError('密码房存档缺少频道凭据，请让玩家重新加入');
      setStatus('lobby');
      return;
    }
    netLog('room', 'connect:start', {
      roomCode,
      host,
      provider: selectedProvider,
      reconnect: Boolean(options?.reconnect),
      restoreHost: Boolean(options?.restoreHost),
      access: nextAccess,
      hasPassword: Boolean(password),
      hasClientId: Boolean(options?.clientId),
      hostClientId,
    });
    setStatus('connecting');
    setConnectingNotice('正在连接在线服务…');
    setError('');
    setMessage(options?.notice ?? '');
    await closeDirectory();
    // GoEasy 断开后立即 reconnect 会丢首批 view，给目录连接一个缓冲
    await new Promise((resolve) => window.setTimeout(resolve, 400));
    accessRef.current = nextAccess;
    channelKeyRef.current = channelKey;
    directGuestsRef.current.clear();
    setCurrentAccess(nextAccess);
    setCreatedPassword(host && nextAccess === 'password' ? password : '');
    const nextName = normalizePlayerName(options?.name ?? name);
    if (nextName) {
      savePlayerName(nextName);
      setSavedName(nextName);
      setName(nextName);
    }
    const controlChannel = roomChannelName(roomCode, channelKey);
    try {
      const reconnectAttempts =
        options?.reconnect || options?.restoreHost ? 3 : 1;
      let client: OnlineClient | null = null;
      let lastError: unknown = null;
      for (let attempt = 1; attempt <= reconnectAttempts; attempt += 1) {
        netLog('room', 'connect:attempt', {
          attempt,
          maxAttempts: reconnectAttempts,
          provider: selectedProvider,
          role: host ? 'host' : 'guest',
        });
        try {
          client = await createOnlineClient({
            name: nextName || (host ? '房主' : '玩家'),
            roomId: roomCode,
            channelKey,
            clientId:
              options?.clientId ??
              (selectedProvider === 'tencent' && host
                ? tencentHostClientId(roomCode)
                : undefined),
            timeoutMs: attempt === 1 ? undefined : 8_000,
            provider: selectedProvider,
            role: host ? 'host' : 'guest',
            hostClientId: host ? undefined : hostClientId,
            extraChannel: host
              ? undefined
              : (id) => onlineGuestChannel(controlChannel, id),
            onMessage: handleMessage,
            onStatus: (state, detail) => {
              netLog(
                'room',
                'net:status',
                { state, detail, provider: selectedProvider },
                state === 'failed' ? 'warn' : 'info',
              );
              if (state === 'failed') {
                setError(detail ? `网络异常：${detail}` : '网络连接异常');
              }
            },
          });
          netLog('room', 'connect:ok', {
            provider: client.provider,
            clientId: client.clientId,
            channel: client.channel,
          });
          break;
        } catch (error) {
          lastError = error;
          netLog(
            'room',
            'connect:attempt-fail',
            {
              attempt,
              message: error instanceof Error ? error.message : String(error),
            },
            'warn',
          );
          if (attempt < reconnectAttempts) {
            await new Promise((resolve) =>
              window.setTimeout(resolve, 700 * attempt),
            );
          }
        }
      }
      if (!client) {
        throw lastError instanceof Error ? lastError : new Error('连接失败');
      }
      setError('');
      clientRef.current = client;
      providerRef.current = client.provider;
      setProvider(client.provider);
      isHostRef.current = host;
      setIsHost(host);
      setCode(roomCode);
      if (host) {
        if (options?.restoreHost) {
          const snapshot = options.restoreHost;
          const ordered = [...snapshot.players].sort(
            (left, right) => left.seat - right.seat,
          );
          if (ordered.length < 2 || !ordered.some((player) => player.seat === 0)) {
            throw new Error('恢复数据不完整');
          }
          playersRef.current = ordered;
          hostPlayersRef.current = ordered;
          setPlayers(ordered);
          startedRef.current = true;
          const restored = createHostSession({
            names: ordered.map((player) => player.name),
            initialState: snapshot.gameState,
            turnTimeoutMs: ONLINE_TURN_TIMEOUT_MS,
            sendToSeat: (seat, data) => {
              if (data.kind !== 'view') {
                return;
              }
              const target = ordered.find((player) => player.seat === seat);
              if (target) {
                sendViewPayload(
                  client,
                  target.clientId,
                  makeOnlineViewPayload(data.publicState, data.privateState, {
                    rev: data.rev,
                    epoch: data.epoch,
                    turnId: data.turnId,
                  }),
                  1,
                );
              }
            },
          });
          hostRef.current = restored;
          setNetLogContext({
            role: 'host',
            room: roomCode,
            provider: client.provider,
            clientId: client.clientId,
          });
          setSession(restored);
          setStatus('game');
          setHostOnlineState(true, 'restore-host');
          setSavedHost(null);
          setCreatedPassword('');
          attachHostPersistence(restored, ordered, {
            roomId: roomCode,
            hostName: snapshot.hostName || nextName || '房主',
            hostClientId: client.clientId,
            provider: client.provider,
            access: nextAccess,
            channelKey,
          });
          for (const guest of ordered.filter((player) => player.seat > 0)) {
            sendToGuest(
              client,
              guest.clientId,
              'welcome',
              {
                seat: guest.seat,
                players: ordered,
                started: true,
                hostId: client.clientId,
                access: accessRef.current,
              },
              1,
            );
            sendSeatView(client, guest.clientId, guest.seat, 1, 'snapshot');
          }
          startHostPresence(ordered);
          return;
        }
        clearHostSnapshot();
        setSavedHost(null);
        const hostPlayer: OnlinePlayer = {
          clientId: client.clientId,
          name: nextName || '房主',
          seat: 0,
        };
        playersRef.current = [hostPlayer];
        hostPlayersRef.current = [hostPlayer];
        setPlayers([hostPlayer]);
        setStatus('room');
        startLobbyAnnounce();
      } else {
        clearHostSnapshot();
        setSavedHost(null);
        welcomeRef.current = false;
        client.send(
          'hello',
          {
            name: nextName || '玩家',
            reconnect: Boolean(options?.reconnect),
            direct: true,
            channelKey,
          },
          undefined,
          { qos: 1 },
        );
        try {
          sessionStorage.setItem(
            'ssap.online',
            JSON.stringify({
              roomId: roomCode,
              clientId: client.clientId,
              name: nextName || '玩家',
              provider: client.provider,
              hostClientId,
              access: nextAccess,
              channelKey,
            }),
          );
        } catch (error) {
          // 恢复信息不可写时忽略
        }
        setSavedRoom(null);
        setStatus('room');
        setTimeout(() => {
          if (welcomeRef.current || clientRef.current !== client) {
            return;
          }
          const fallback = options?.fallbackProvider;
          if (fallback) {
            netLog(
              'room',
              'join:timeout',
              { roomCode, action: 'fallback', fallback },
              'warn',
            );
            client.leave();
            clientRef.current = null;
            setConnectingNotice('主通道未找到房间，正在尝试备用通道腾讯云 IM…');
            void connectRoom(roomCode, false, {
              access: nextAccess,
              password,
              provider: fallback,
              hostClientId:
                fallback === 'tencent'
                  ? tencentHostClientId(roomCode)
                  : undefined,
              notice: '主通道未找到房间，已切换到备用通道腾讯云 IM。',
            });
            return;
          }
          netLog(
            'room',
            'join:timeout',
            {
              roomCode,
              action: 'fail',
              provider: client.provider,
              access: nextAccess,
            },
            'warn',
          );
          recordJoinFailure(roomCode);
          client.leave();
          clientRef.current = null;
          setStatus('lobby');
          const hint =
            nextAccess === 'password'
              ? '房间码或密码不正确，或房主不在线'
              : '没有找到房间，或房主不在线；若是密码房，请填写密码或从房间列表加入';
          const blocked = joinBlockRemaining(roomCode);
          const suffix =
            blocked > 0
              ? `。尝试过于频繁，请 ${Math.ceil(blocked / 1000)} 秒后再试`
              : '';
          if (joinPromptRef.current) {
            setJoinPromptError(hint);
            setJoinPrompt(joinPromptRef.current);
          }
          setError(`${hint}${suffix}`);
        }, 3000);
      }
    } catch (connectionError) {
      netLog(
        'room',
        'connect:error',
        {
          roomCode,
          host,
          message:
            connectionError instanceof Error
              ? connectionError.message
              : String(connectionError),
        },
        'error',
      );
      setError(String(connectionError));
      setStatus('error');
    }
  };

  const rememberName = () => {
    const saved = savePlayerName(name);
    setSavedName(saved);
    if (saved && saved !== name) {
      setName(saved);
    }
  };

  const createRoom = async () => {
    netLog('room', 'ui:create-room', {
      hasName: canCreateRoom(name),
      access: roomAccess,
    });
    if (!canCreateRoom(name)) {
      setError('请先填写昵称');
      return;
    }
    if (roomAccess === 'password' && !isValidRoomPassword(roomPassword)) {
      setError('密码房需要 4-6 位数字密码');
      return;
    }
    const roomCode = makeRoomCode();
    setStatus('connecting');
    setError('');
    setMessage('');
    setConnectingNotice('正在检测主通道 GoEasy…');
    try {
      // GoEasy SDK 是全局单例，探测前必须释放大厅目录连接。
      await closeDirectory();
      const selection = await selectHostOnlineProvider({
        roomId: roomCode,
        onProgress: setConnectingNotice,
      });
      await connectRoom(roomCode, true, {
        access: roomAccess,
        password:
          roomAccess === 'password' ? sanitizeRoomPassword(roomPassword) : '',
        provider: selection.provider,
        clientId:
          selection.provider === 'tencent'
            ? tencentHostClientId(roomCode)
            : undefined,
        notice: selection.notice,
      });
    } catch (selectionError) {
      setStatus('lobby');
      setError(
        selectionError instanceof Error
          ? selectionError.message
          : String(selectionError),
      );
    }
  };

  const joinRoomByCode = async (
    targetValue: string,
    passwordValue = '',
    providerHint: OnlineProvider | null = null,
    hostHint: string | null = null,
  ) => {
    const target = targetValue.trim();
    netLog('room', 'ui:join', {
      target,
      hasName: canCreateRoom(name),
      hasPassword: Boolean(passwordValue.trim()),
      providerHint,
      hostHint: Boolean(hostHint),
    });
    if (!canJoinRoom(name, target)) {
      setError(
        canCreateRoom(name) ? `请输入 ${ROOM_CODE_LENGTH} 位房间码` : '请先填写昵称',
      );
      return;
    }
    const password = sanitizeRoomPassword(passwordValue);
    if (passwordValue.trim() && !isValidRoomPassword(password)) {
      setError('密码需要 4-6 位数字');
      return;
    }
    const blocked = joinBlockRemaining(target);
    if (blocked > 0) {
      setError(`尝试过于频繁，请 ${Math.ceil(blocked / 1000)} 秒后再试`);
      return;
    }
    setJoinCode(target);
    if (password) {
      setJoinPassword(password);
    }
    setStatus('connecting');
    setError('');
    setMessage('');
    setConnectingNotice('正在检测在线通道…');
    try {
      await closeDirectory();
      const selection = providerHint
        ? { provider: providerHint }
        : await selectGuestOnlineProvider({ onProgress: setConnectingNotice });
      const fallbackProvider =
        !providerHint && selection.provider === 'goeasy' && isTencentConfigured
          ? 'tencent'
          : undefined;
      await connectRoom(target, false, {
        access: password ? 'password' : 'public',
        password,
        provider: selection.provider,
        hostClientId:
          selection.provider === 'tencent'
            ? hostHint ?? tencentHostClientId(target)
            : undefined,
        fallbackProvider,
        notice: selection.notice,
      });
    } catch (selectionError) {
      setStatus('lobby');
      setError(
        selectionError instanceof Error
          ? selectionError.message
          : String(selectionError),
      );
    }
  };

  const requestJoinRoom = (room: RoomSummary) => {
    netLog('room', 'ui:room-click', {
      roomId: room.roomId,
      access: room.access,
      joinable: room.joinable,
      players: room.players,
      started: room.started,
    });
    if (!canCreateRoom(name)) {
      setError('请先填写昵称');
      return;
    }
    if (room.access === 'password') {
      openJoinPrompt(room);
      return;
    }
    void joinRoomByCode(room.roomId, '', 'goeasy');
  };

  const confirmJoinPrompt = () => {
    const room = joinPromptRef.current;
    if (!room) {
      return;
    }
    if (!isValidRoomPassword(joinPromptPassword)) {
      setJoinPromptError('请输入 4-6 位数字密码');
      return;
    }
    const blocked = joinBlockRemaining(room.roomId);
    if (blocked > 0) {
      setJoinPromptError(`尝试过于频繁，请 ${Math.ceil(blocked / 1000)} 秒后再试`);
      return;
    }
    setJoinPromptError('');
    void joinRoomByCode(
      room.roomId,
      sanitizeRoomPassword(joinPromptPassword),
      'goeasy',
    );
  };

  const chooseRoomAccess = (access: RoomAccess) => {
    setRoomAccess(access);
    saveRoomAccessPreference(access);
    if (access !== 'password') {
      setRoomPassword('');
    }
  };

  const joinRoom = () => joinRoomByCode(joinCode, joinPassword);

  useEffect(() => {
    if (autoHandledRef.current || status !== 'lobby') {
      return;
    }
    const action = autoActionRef.current;
    if (!action) {
      return;
    }
    if (action === 'create') {
      if (!canCreateRoom(name)) {
        if (!normalizePlayerName(name)) {
          const guestName = savePlayerName(makeGuestName());
          setName(guestName);
          setSavedName(guestName);
        }
        return;
      }
    } else if (!canJoinRoom(name, joinCode)) {
      if (!normalizePlayerName(name)) {
        const guestName = savePlayerName(makeGuestName());
        setName(guestName);
        setSavedName(guestName);
      }
      return;
    }
    autoHandledRef.current = true;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('create');
      url.searchParams.delete('join');
      url.searchParams.delete('provider');
      url.searchParams.delete('host');
      url.hash = '#/online';
      window.history.replaceState(null, '', url.href);
    } catch (error) {
      // 地址栏不可写时忽略
    }
    if (action === 'create') {
      void createRoom();
    } else {
      void joinRoomByCode(
        joinCode,
        '',
        autoProviderRef.current,
        autoHostRef.current,
      );
    }
  }, [status, joinCode, name]);

  const startGame = () => {
    const client = clientRef.current;
    netLog('room', 'ui:start-game', {
      players: playersRef.current.length,
      hasClient: Boolean(client),
    });
    if (!client || playersRef.current.length < 2) {
      return;
    }
    stopLobbyAnnounce(true);
    startedRef.current = true;
    const ordered = [...playersRef.current].sort(
      (left, right) => left.seat - right.seat,
    );
    hostPlayersRef.current = ordered;
    client.send('start', { players: ordered });
    const host = createHostSession({
      names: ordered.map((player) => player.name),
      rules: { ...rulesForMode(extraModeRef.current), stealMode: 'veil' },
      turnTimeoutMs: ONLINE_TURN_TIMEOUT_MS,
      sendToSeat: (seat, data) => {
        if (data.kind !== 'view') {
          return;
        }
        const target = ordered.find((player) => player.seat === seat);
        if (target) {
          sendViewPayload(
            client,
            target.clientId,
            makeOnlineViewPayload(data.publicState, data.privateState, {
              rev: data.rev,
              epoch: data.epoch,
              turnId: data.turnId,
            }),
            1,
          );
        }
      },
    });
    hostRef.current = host;
    setNetLogContext({
      role: 'host',
      room: client.roomId,
      provider: client.provider,
      clientId: client.clientId,
    });
    setSession(host);
    setStatus('game');
    setHostOnlineState(true, 'start');
    setSavedHost(null);
    attachHostPersistence(host, ordered, {
      roomId: client.roomId,
      hostName: ordered[0]?.name ?? '房主',
      hostClientId: client.clientId,
      provider: client.provider,
      access: accessRef.current,
      channelKey: channelKeyRef.current,
    });
    startHostPresence(ordered);
  };

  const leave = () => {
    netLog('room', 'ui:leave', {
      roomId: code,
      isHost: isHostRef.current,
      started: startedRef.current,
    });
    try {
      sessionStorage.removeItem('ssap.online');
    } catch (error) {
      // 忽略清理失败
    }
    clearHostSnapshot();
    stopHostPresence();
    if (heartbeatRef.current !== null) {
      window.clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
    if (ackSyncTimerRef.current !== null) {
      window.clearTimeout(ackSyncTimerRef.current);
      ackSyncTimerRef.current = null;
    }
    hostUnsubRef.current?.();
    hostUnsubRef.current = null;
    pendingActionsRef.current.clear();
    processedActionsRef.current.clear();
    viewChunksRef.current.clear();
    lastViewAtRef.current = 0;
    lastSyncAtRef.current = 0;
    stopLobbyAnnounce(true);
    closeJoinPrompt();
    accessRef.current = 'public';
    channelKeyRef.current = undefined;
    providerRef.current = null;
    setProvider(null);
    setMessage('');
    directGuestsRef.current.clear();
    setCurrentAccess('public');
    setCreatedPassword('');
    setSavedRoom(null);
    setSavedHost(null);
    if (isHostRef.current && startedRef.current) {
      clientRef.current?.send('host-left', {}, undefined, { qos: 1 });
    }
    clientRef.current?.leave();
    clientRef.current = null;
    hostRef.current?.dispose();
    hostRef.current = null;
    guestRef.current = null;
    setSession(null);
    setStatus('lobby');
    setPlayers([]);
    playersRef.current = [];
    hostPlayersRef.current = [];
    isHostRef.current = false;
    startedRef.current = false;
    setHostOnlineState(true, 'leave');
    window.location.hash = '#/';
  };

  useEffect(() => {
    netLog('room', 'online:init', {
      goeasy: isGoEasyConfigured,
      tencent: isTencentConfigured,
      href: window.location.href,
      visibility: document.visibilityState,
    });
    try {
      const raw = sessionStorage.getItem('ssap.online');
      if (raw) {
        const parsed = JSON.parse(raw) as {
          roomId?: string;
          clientId?: string;
          name?: string;
          provider?: OnlineProvider;
          hostClientId?: string;
          access?: RoomAccess;
          channelKey?: string;
        };
        if (parsed.roomId && parsed.clientId) {
          setSavedRoom({
            roomId: parsed.roomId,
            clientId: parsed.clientId,
            name: parsed.name ?? '',
            provider:
              parsed.provider === 'tencent'
                ? 'tencent'
                : parsed.provider === 'goeasy'
                  ? 'goeasy'
                  : undefined,
            hostClientId:
              typeof parsed.hostClientId === 'string'
                ? parsed.hostClientId
                : undefined,
            access: isRoomAccess(parsed.access) ? parsed.access : undefined,
            channelKey:
              typeof parsed.channelKey === 'string' ? parsed.channelKey : undefined,
          });
        }
      }
    } catch (error) {
      // 忽略损坏的恢复信息
    }
    return () => {
      stopHostPresence();
      if (heartbeatRef.current !== null) {
        window.clearInterval(heartbeatRef.current);
        heartbeatRef.current = null;
      }
      if (ackSyncTimerRef.current !== null) {
        window.clearTimeout(ackSyncTimerRef.current);
        ackSyncTimerRef.current = null;
      }
      hostUnsubRef.current?.();
      hostUnsubRef.current = null;
      pendingActionsRef.current.clear();
      viewChunksRef.current.clear();
      clientRef.current?.leave();
    };
  }, []);

  useEffect(() => {
    if (!isOnlineConfigured) {
      return;
    }
    const snapshot = readHostSnapshot('online');
    if (!snapshot) {
      return;
    }
    let isReload = false;
    try {
      const navigation = performance.getEntriesByType('navigation')[0] as
        | PerformanceNavigationTiming
        | undefined;
      isReload = navigation?.type === 'reload';
    } catch (error) {
      isReload = false;
    }
    if (!isReload) {
      setSavedHost(snapshot);
      return;
    }
    const timer = window.setTimeout(() => {
      if (autoRestoreRef.current || clientRef.current || guestRef.current) {
        return;
      }
      autoRestoreRef.current = true;
      void connectRoom(snapshot.roomId, true, {
        clientId: snapshot.hostClientId,
        name: snapshot.hostName,
        restoreHost: snapshot,
        provider: snapshot.provider,
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    heartbeatRef.current = window.setInterval(() => {
      if (isHostRef.current || !startedRef.current || !guestRef.current) {
        return;
      }
      setHostOnlineState(
        isPresenceOnline(guestHostSeenRef.current),
        'heartbeat',
      );
    }, 5000);
    return () => {
      if (heartbeatRef.current !== null) {
        window.clearInterval(heartbeatRef.current);
        heartbeatRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (status !== 'waiting') {
      return undefined;
    }
    if (guestRef.current) {
      setStatus('game');
      return undefined;
    }
    const askHost = () => {
      if (guestRef.current) {
        return;
      }
      clientRef.current?.send(
        'hello',
        { name: name.trim() || '玩家', reconnect: true, direct: true },
        undefined,
        { qos: 1 },
      );
    };
    askHost();
    const timer = window.setInterval(askHost, 2500);
    return () => window.clearInterval(timer);
  }, [status, name]);

  useEffect(() => {
    const watchdog = window.setInterval(() => {
      if (isHostRef.current || !startedRef.current) {
        return;
      }
      if (Date.now() - lastViewAtRef.current > VIEW_SILENCE_MS) {
        const silentMs = Date.now() - lastViewAtRef.current;
        netLog('room', 'view:silence', { silentMs });
        if (!viewSilenceIncidentRef.current) {
          viewSilenceIncidentRef.current = true;
          markNetLogIncident('view-silence', {
            silentMs,
            rev: guestRef.current?.getView().rev,
            turnId: guestRef.current?.getView().turnId,
          });
        }
        requestSync(false, 'view-silence');
      }
    }, 3000);
    const retry = window.setInterval(() => {
      const client = clientRef.current;
      const hostId = hostIdRef.current;
      if (!client || !hostId || pendingActionsRef.current.size === 0) {
        return;
      }
      const now = Date.now();
      for (const [actionId, pending] of pendingActionsRef.current) {
        if (now - pending.lastSentAt < ACTION_RETRY_MS) {
          continue;
        }
        if (pending.attempts >= ACTION_MAX_ATTEMPTS) {
          pendingActionsRef.current.delete(actionId);
          const text = '操作未确认，正在重新同步对局…';
          netLog(
            'room',
            'action:timeout',
            { actionId, kind: pending.action.kind, attempts: pending.attempts },
            'warn',
          );
          setError(text);
          setGameNotice((previous) => ({ id: (previous?.id ?? 0) + 1, text }));
          markNetLogIncident('action-timeout', {
            actionId,
            kind: pending.action.kind,
            attempts: pending.attempts,
          });
          requestSync(true, 'action-timeout');
          continue;
        }
        pending.attempts += 1;
        pending.lastSentAt = now;
        netLog(
          'room',
          'action:retry',
          {
            actionId,
            kind: pending.action.kind,
            attempts: pending.attempts,
          },
          'warn',
        );
        client.send(
          'action',
          {
            kind: 'action',
            action: pending.action,
            actionId,
            turnId: pending.turnId,
          },
          hostId,
          { qos: 1 },
        );
      }
    }, 600);
    const onVisible = () => {
      netLog('room', 'visibility', { state: document.visibilityState });
      if (document.visibilityState === 'visible') {
        requestSync(false, 'visible');
      }
    };
    const onOnline = () => {
      netLog('room', 'network:online');
      requestSync(false, 'network-online');
    };
    const onOffline = () => netLog('room', 'network:offline', undefined, 'warn');
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.clearInterval(watchdog);
      window.clearInterval(retry);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (status !== 'lobby' || !isOnlineConfigured) {
      return undefined;
    }
    if (!isGoEasyConfigured) {
      setOnlineRoomsLoading(false);
      setOnlineRoomsError(
        '备用通道模式暂不展示公共房间列表，请使用邀请链接或房间码加入。',
      );
      return undefined;
    }
    let cancelled = false;
    let attempts = 0;
    let retryTimer: number | null = null;
    setOnlineRoomsLoading(true);

    const connectDirectory = () => {
      attempts += 1;
      // 房间连接 leave 后要等 GoEasy 真正断开，再挂大厅目录
      const creation = createOnlineDirectory({
        onMessage: handleLobbyMessage,
        onStatus: (state, detail) => {
          if (state === 'failed' && !cancelled) {
            setOnlineRoomsError(detail ? `房间列表不可用：${detail}` : '房间列表暂不可用');
          }
        },
      });
      directoryConnectRef.current = creation;
      void creation
        .then((directory) => {
          if (cancelled) {
            void directory.close();
            return;
          }
          directoryRef.current = directory;
          setOnlineRoomsLoading(false);
          setOnlineRoomsError('');
        })
        .catch(() => {
          if (cancelled) {
            return;
          }
          setOnlineRoomsLoading(false);
          if (attempts < 3) {
            setOnlineRoomsError(`房间列表重连中（${attempts}/3）`);
            retryTimer = window.setTimeout(connectDirectory, 2500 * attempts);
            return;
          }
          setOnlineRoomsError('房间列表暂不可用，仍可用房间码');
        })
        .finally(() => {
          if (directoryConnectRef.current === creation) {
            directoryConnectRef.current = null;
          }
        });
    };

    const timer = window.setTimeout(connectDirectory, 700);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
      void closeDirectory();
    };
  }, [status]);

  useEffect(() => {
    if (status !== 'lobby') {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setOnlineRooms((previous) => pruneRoomSummaries(previous));
      const timestamp = Date.now();
      for (const [roomId, closedAt] of closedRoomsRef.current) {
        if (timestamp - closedAt > ROOM_LIST_TTL_MS) {
          closedRoomsRef.current.delete(roomId);
        }
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [status]);

  if (status === 'game' && session) {
    return (
      <GameTable
        key={recoveryKey}
        session={session}
        title={`在线 · 房间 ${code}${provider === 'tencent' ? ' · 备用通道' : ''}`}
        onExit={leave}
        connectionNotice={!hostOnline ? '房主连接中断，正在等待恢复…' : ''}
        remoteNotice={gameNotice ?? undefined}
        diagnostics
      />
    );
  }

  const inviteHostId =
    provider === 'tencent'
      ? isHost
        ? clientRef.current?.clientId ?? ''
        : hostIdRef.current
      : '';
  const onlineInviteUrl = code
    ? buildRoomInviteUrl(window.location.href, 'online', code, {
        access: currentAccess === 'password' ? 'password' : undefined,
        autoJoin: currentAccess !== 'password',
        provider: provider ?? undefined,
        host: inviteHostId || undefined,
      })
    : '';

  return (
    <RoomPage
      title={UI.onlineTitle}
      eyebrow="ONLINE PLAY"
      lead="房间码邀请，远程朋友也能一起玩。房主是权威，其他人只发送操作。"
      paperClassName={roomAccess === 'password' ? 'is-password-room' : undefined}
    >
        {status === 'unconfigured' && (
          <div className="lan-error">
            <p className="lan-error-text">未配置在线联机通道，在线联机不可用。</p>
            <p className="lan-note">
              在项目根目录的 <code>.env.local</code> 中设置{' '}
              <code>VITE_GOEASY_APPKEY</code>，或配置腾讯云 IM 的{' '}
              <code>VITE_TENCENT_IM_SDKAPPID</code> 与{' '}
              <code>VITE_TENCENT_USERSIG_URL</code>，然后重新构建。
            </p>
            <a className="paper-btn" href="#/">
              返回大厅
            </a>
          </div>
        )}

        {status === 'connecting' && (
          <p className="lan-note">{connectingNotice}</p>
        )}

        {status === 'error' && (
          <div className="lan-error">
            <p className="lan-error-text">{error}</p>
            <button type="button" className="paper-btn" onClick={() => setStatus('lobby')}>
              重试
            </button>
            <a className="paper-btn paper-btn--ghost" href="#/">
              返回大厅
            </a>
          </div>
        )}

        {status === 'lobby' && (
          <div className="lan-form">
            <div className="lan-form__col lan-form__col--create">
            <label className="lan-label" htmlFor="online-name">
              昵称
            </label>
            <input
              id="online-name"
              className="field field--line"
              value={name}
              maxLength={12}
              placeholder="给自己起个名字"
              onChange={(event) => {
                setName(event.target.value);
                setSavedName(savePlayerName(event.target.value));
              }}
              onBlur={rememberName}
            />
            {savedName && (
              <div className="name-memory">
                ✓ 已记住此设备：<b>{savedName}</b>
                <button
                  type="button"
                  onClick={() => {
                    clearPlayerName();
                    setSavedName('');
                  }}
                >
                  清除
                </button>
              </div>
            )}
            <div className="room-access" role="radiogroup" aria-label="房间可见性">
              {(Object.keys(ACCESS_COPY) as RoomAccess[]).map((access) => (
                <label
                  key={access}
                  className={`room-access__option${roomAccess === access ? ' is-active' : ''}`}
                >
                  <input
                    type="radio"
                    name="room-access"
                    value={access}
                    checked={roomAccess === access}
                    onChange={() => chooseRoomAccess(access)}
                  />
                  <b>{ACCESS_COPY[access].label}</b>
                </label>
              ))}
            </div>
            <p className="room-access__hint">{ACCESS_COPY[roomAccess].hint}</p>
            {roomAccess === 'password' && (
              <div className="room-access__password">
                <label className="lan-label" htmlFor="room-password">
                  加入密码
                </label>
                <input
                  id="room-password"
                  className="field field--line"
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={6}
                  value={roomPassword}
                  placeholder="4-6 位数字"
                  onChange={(event) =>
                    setRoomPassword(sanitizeRoomPassword(event.target.value))
                  }
                />
              </div>
            )}
            {savedHost && (
              <div className="lan-resume">
                <p className="lan-note">
                  检测到未结束的对局 <b>{savedHost.roomId}</b>（你是房主）
                </p>
                <button
                  type="button"
                  className="paper-btn"
                  onClick={() => {
                    void connectRoom(savedHost.roomId, true, {
                      clientId: savedHost.hostClientId,
                      name: savedHost.hostName,
                      restoreHost: savedHost,
                      provider: savedHost.provider,
                    });
                  }}
                >
                  恢复主持
                </button>
                <button
                  type="button"
                  className="paper-btn paper-btn--ghost"
                  onClick={() => {
                    clearHostSnapshot();
                    setSavedHost(null);
                  }}
                >
                  放弃恢复
                </button>
              </div>
            )}
            {savedRoom && !savedHost && (
              <div className="lan-resume">
                <p className="lan-note">
                  检测到未结束的房间 <b>{savedRoom.roomId}</b>
                </p>
                <button
                  type="button"
                  className="paper-btn paper-btn--ghost"
                  onClick={() => {
                    setName(savedRoom.name);
                    void connectRoom(savedRoom.roomId, false, {
                      clientId: savedRoom.clientId,
                      reconnect: true,
                      name: savedRoom.name,
                      provider: savedRoom.provider,
                      hostClientId: savedRoom.hostClientId,
                      access: savedRoom.access,
                      channelKey: savedRoom.channelKey,
                    });
                  }}
                >
                  恢复房间
                </button>
              </div>
            )}
            <button
              type="button"
              className="paper-btn"
              onClick={createRoom}
              disabled={
                !canCreateRoom(name) ||
                (roomAccess === 'password' && !isValidRoomPassword(roomPassword))
              }
            >
              创建房间
            </button>
            </div>

            <div className="lan-form__col lan-form__col--enter">
            <div className="lan-divider">或加入已有房间</div>
            <div className="lan-join">
              <input
                className="field field--line"
                value={joinCode}
                maxLength={6}
                inputMode="numeric"
                placeholder="6 位房间码"
                onChange={(event) => setJoinCode(event.target.value.replace(/\D/g, ''))}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    joinRoom();
                  }
                }}
              />
              <button
                type="button"
                className="paper-btn paper-btn--ghost"
                onClick={joinRoom}
                disabled={
                  !canJoinRoom(name, joinCode) ||
                  (joinPassword.trim().length > 0 && !isValidRoomPassword(joinPassword))
                }
              >
                加入
              </button>
            </div>
            <button
              type="button"
              className="lan-join__password"
              aria-expanded={joinPasswordOpen}
              onClick={() => {
                setJoinPasswordOpen((open) => !open);
                if (joinPasswordOpen) {
                  setJoinPassword('');
                }
              }}
            >
              {joinPasswordOpen ? '取消密码输入' : '密码房？填写加入密码'}
            </button>
            {joinPasswordOpen && (
              <input
                className="field field--line"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                value={joinPassword}
                placeholder="4-6 位数字密码"
                aria-label="加入密码"
                onChange={(event) =>
                  setJoinPassword(sanitizeRoomPassword(event.target.value))
                }
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    joinRoom();
                  }
                }}
              />
            )}
            {error && <p className="lan-error-text">{error}</p>}
            <RoomListSection
              rooms={onlineRooms}
              loading={onlineRoomsLoading}
              error={onlineRoomsError}
              onJoin={requestJoinRoom}
              emptyText="暂无公开或密码房，创建一个或用房间码加入"
              mode="online"
            />
            <CopyButton
              text={() => formatNetLog()}
              successMessage="诊断日志已复制，可发给开发者排查"
            >
              复制在线诊断日志
            </CopyButton>
            </div>
          </div>
        )}

        {status === 'room' && (
          <div className="lan-room">
            <div className="lan-code-label">房间码</div>
            <div className="lan-code">{code}</div>
            <div className="lan-actions">
              <CopyButton text={code} successMessage="房间码已复制">
                复制房间码
              </CopyButton>
              <CopyButton text={onlineInviteUrl} successMessage="邀请链接已复制">
                {currentAccess === 'password' ? '复制邀请链接（不含密码）' : '复制邀请链接'}
              </CopyButton>
              {isHost && currentAccess === 'password' && createdPassword && (
                <CopyButton
                  text={[
                    '海盐折纸 · 密码房',
                    `房间码：${code}`,
                    `密码：${createdPassword}`,
                    `链接：${onlineInviteUrl}`,
                  ].join('\n')}
                  successMessage="邀请信息已复制"
                >
                  复制邀请信息
                </CopyButton>
              )}
            </div>

            <div className="lan-room__access">
              <span className={`lan-access-badge is-${currentAccess}`}>
                {ACCESS_COPY[currentAccess].label}
              </span>
              <small>
                {currentAccess === 'public' &&
                  (provider === 'tencent'
                    ? '备用通道房间暂不进入公共列表，请用邀请链接或房间码邀请'
                    : '已显示在房间列表，任何人可加入')}
                {currentAccess === 'password' &&
                  (isHost
                    ? createdPassword
                      ? `密码：${createdPassword}（仅本机本次显示）`
                      : '密码未在本机保存，请凭记忆告知朋友'
                    : '已通过密码加入；邀请链接不含密码')}
                {currentAccess === 'private' && '不出现在房间列表，仅凭房间码邀请'}
              </small>
            </div>

            <div className="lan-players">
              <h3>玩家 {players.length}/4</h3>
              <ul>
                {players.map((player) => (
                  <li key={player.clientId}>
                    <span>{player.name}</span>
                    <small>
                      {player.seat === 0 ? '房主' : ''}
                      {player.clientId === clientRef.current?.clientId ? ' · 你' : ''}
                    </small>
                  </li>
                ))}
              </ul>
            </div>

            {isHost ? (
              <>
                <label className="lan-extra">
                  <input
                    type="checkbox"
                    checked={extraMode}
                    onChange={(event) => setExtraMode(event.target.checked)}
                  />
                  <span>
                    Extra 扩展
                    <small>追加 Extra Salt 卡牌 + Extra Pepper 事件（仅本局）</small>
                  </span>
                </label>
                <button
                  type="button"
                  className="paper-btn"
                  disabled={players.length < 2}
                  onClick={startGame}
                >
                  {players.length < 2 ? '等待至少 2 人' : '开始游戏'}
                </button>
              </>
            ) : (
              <p className="lan-note">等待房主开始…</p>
            )}

            <button type="button" className="paper-btn paper-btn--ghost" onClick={leave}>
              退出房间
            </button>
            <CopyButton
              text={() => formatNetLog()}
              successMessage="诊断日志已复制，可发给开发者排查"
            >
              复制诊断日志
            </CopyButton>
            {message && <p className="lan-note">{message}</p>}
            {error && <p className="lan-error-text">{error}</p>}
            {provider && (
              <p className="lan-channel-note">
                联机方案：<b>{onlineProviderLabel(provider)}</b>
                {provider === 'tencent' ? '（GoEasy 不可用时自动启用）' : ''}
              </p>
            )}
          </div>
        )}

        {status === 'waiting' && (
          <div className="lan-waiting">
            <p className="lan-note">房主正在发牌…</p>
            <p className="lan-note">若长时间未进入，请让房主重新开始。</p>
            {provider && (
              <p className="lan-channel-note">
                联机方案：<b>{onlineProviderLabel(provider)}</b>
                {provider === 'tencent' ? '（GoEasy 不可用时自动启用）' : ''}
              </p>
            )}
            <CopyButton
              text={() => formatNetLog()}
              successMessage="诊断日志已复制，可发给开发者排查"
            >
              复制诊断日志
            </CopyButton>
          </div>
        )}
      {joinPrompt && status === 'lobby' && (
        <div
          className="table-sheet room-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="输入房间密码"
          onPointerDown={closeJoinPrompt}
        >
          <div
            ref={joinPromptPanelRef}
            className="table-sheet__panel room-sheet__panel room-password"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="sheet-close"
              aria-label="关闭密码输入"
              onClick={closeJoinPrompt}
            >
              ✕
            </button>
            <h2 className="room-sheet__title">密码房</h2>
            <p className="room-sheet__hint">
              {joinPrompt.hostName} 的房间 {joinPrompt.roomId} · {joinPrompt.players}/
              {joinPrompt.capacity}
            </p>
            <label className="lan-label" htmlFor="join-password">
              加入密码
            </label>
            <input
              id="join-password"
              className="field field--line"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={joinPromptPassword}
              placeholder="4-6 位数字"
              onChange={(event) =>
                setJoinPromptPassword(sanitizeRoomPassword(event.target.value))
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  confirmJoinPrompt();
                }
              }}
            />
            {joinPromptError && (
              <p className="lan-error-text" role="alert">
                {joinPromptError}
              </p>
            )}
            <div className="room-password__actions">
              <button
                type="button"
                className="paper-btn"
                onClick={confirmJoinPrompt}
                disabled={!isValidRoomPassword(joinPromptPassword)}
              >
                加入房间
              </button>
              <button
                type="button"
                className="paper-btn paper-btn--ghost"
                onClick={closeJoinPrompt}
              >
                取消
              </button>
            </div>
          </div>
        </div>
      )}
    </RoomPage>
  );
}