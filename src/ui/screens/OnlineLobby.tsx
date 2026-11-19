import { useEffect, useRef, useState } from 'react';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { GameTable } from './GameTable';
import {
  createOnlineClient,
  createOnlineDirectory,
  isOnlineConfigured,
  type OnlineClient,
  type OnlineDirectory,
} from '../../net/online-client';
import {
  LOBBY_HEARTBEAT_MS,
  joinOnlineViewChunks,
  makeOnlineViewPayload,
  makeRoomCode,
  nextSeat,
  splitOnlineView,
  type OnlineAckPayload,
  type OnlineEnvelope,
  type OnlineLobbyMessage,
  type OnlinePlayer,
  type OnlineRelay,
  type OnlineViewChunkPayload,
  type OnlineViewPayload,
} from '../../net/online-protocol';
import {
  mergeRoomSummaries,
  pruneRoomSummaries,
  type RoomSummary,
} from '../../net/room-summary';
import { RoomListSection } from '../components/RoomList';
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
import {
  clearPlayerName,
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
import { readOnlineEntryAction, type OnlineEntryAction } from '../online-entry';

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
const ACTION_MAX_ATTEMPTS = 4;
const MAX_TRACKED_ACTIONS = 80;

export function OnlineLobby() {
  const [status, setStatus] = useState<Status>(
    isOnlineConfigured ? 'lobby' : 'unconfigured',
  );
  const [name, setName] = useState(readPlayerName);
  const [savedName, setSavedName] = useState(readPlayerName);
  const autoActionRef = useRef<OnlineEntryAction>(
    readOnlineEntryAction(window.location.search, window.location.hash),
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
  const [players, setPlayers] = useState<OnlinePlayer[]>([]);
  const [isHost, setIsHost] = useState(false);
  const [session, setSession] = useState<GameSession | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [savedRoom, setSavedRoom] = useState<{
    roomId: string;
    clientId: string;
    name: string;
  } | null>(null);
  const [savedHost, setSavedHost] = useState<HostSnapshot | null>(null);
  const [hostOnline, setHostOnline] = useState(true);
  const [onlineRooms, setOnlineRooms] = useState<RoomSummary[]>([]);
  const [onlineRoomsLoading, setOnlineRoomsLoading] = useState(true);
  const [onlineRoomsError, setOnlineRoomsError] = useState('');
  const [publicRoom, setPublicRoom] = useState(true);

  const clientRef = useRef<OnlineClient | null>(null);
  const hostRef = useRef<HostSession | null>(null);
  const guestRef = useRef<GuestSession | null>(null);
  const playersRef = useRef<OnlinePlayer[]>([]);
  const hostPlayersRef = useRef<OnlinePlayer[]>([]);
  const isHostRef = useRef(false);
  const startedRef = useRef(false);
  const welcomeRef = useRef(false);
  const hostIdRef = useRef('');
  const hostUnsubRef = useRef<(() => void) | null>(null);
  const directoryRef = useRef<OnlineDirectory | null>(null);
  const directoryConnectRef = useRef<Promise<OnlineDirectory> | null>(null);
  const directoryCloseRef = useRef<Promise<void> | null>(null);
  const publicRoomRef = useRef(true);
  const lobbyAnnounceTimerRef = useRef<number | null>(null);
  const presenceRef = useRef(
    new Map<string, { seat: number; lastSeen: number; connected: boolean }>(),
  );
  const hostPingTimerRef = useRef<number | null>(null);
  const presenceTimerRef = useRef<number | null>(null);
  const guestHostSeenRef = useRef(0);
  const heartbeatRef = useRef<number | null>(null);
  const autoRestoreRef = useRef(false);
  const lastViewAtRef = useRef(0);
  const lastSyncAtRef = useRef(0);
  const actionSeqRef = useRef(0);
  const pendingActionsRef = useRef(
    new Map<string, { action: Action; attempts: number; lastSentAt: number }>(),
  );
  const processedActionsRef = useRef(new Map<string, string[]>());
  const viewChunksRef = useRef(
    new Map<string, { chunks: OnlineViewChunkPayload[]; updatedAt: number }>(),
  );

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
        clientRef.current?.send('ping', {
          t: Date.now(),
          rev: hostView?.rev,
          epoch: hostView?.epoch,
        });
      }
    };
    ping();
    hostPingTimerRef.current = window.setInterval(ping, PRESENCE_PING_MS);
    presenceTimerRef.current = window.setInterval(() => {
      if (!isHostRef.current || !startedRef.current) {
        return;
      }
      const timestamp = Date.now();
      for (const info of presenceRef.current.values()) {
        const online = isPresenceOnline(info.lastSeen, timestamp);
        if (online !== info.connected) {
          info.connected = online;
          hostRef.current?.setConnected(info.seat, online);
        }
      }
    }, 5000);
  };

  const attachHostPersistence = (
    host: HostSession,
    players: OnlinePlayer[],
    meta: { roomId: string; hostName: string; hostClientId: string },
  ) => {
    hostUnsubRef.current?.();
    const persist = () => {
      saveHostSnapshot({
        v: 1,
        kind: 'online',
        roomId: meta.roomId,
        hostName: meta.hostName,
        hostClientId: meta.hostClientId,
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

  const sendViewPayload = (
    client: OnlineClient,
    clientId: string,
    payload: OnlineViewPayload,
    qos: 0 | 1 = 1,
  ) => {
    const chunks = splitOnlineView(payload);
    if (!chunks) {
      client.send('view', payload, clientId, { qos });
      return;
    }
    for (const chunk of chunks) {
      client.send('view-chunk', chunk, clientId, { qos });
    }
  };

  const sendSeatView = (
    client: OnlineClient,
    clientId: string,
    seat: number,
    qos: 0 | 1 = 1,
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
      }),
      qos,
    );
  };

  const requestSync = () => {
    if (!startedRef.current || isHostRef.current) {
      return;
    }
    const client = clientRef.current;
    const hostId = hostIdRef.current;
    if (!client || !hostId) {
      return;
    }
    const now = Date.now();
    if (now - lastSyncAtRef.current < SYNC_COOLDOWN_MS) {
      return;
    }
    lastSyncAtRef.current = now;
    client.send('sync', {}, hostId, { qos: 1 });
  };

  const applyViewPayload = (payload: OnlineViewPayload, from: string) => {
    if (!hostIdRef.current) {
      hostIdRef.current = from;
    }
    startedRef.current = true;
    guestHostSeenRef.current = Date.now();
    setHostOnline(true);
    lastViewAtRef.current = Date.now();
    if (guestRef.current) {
      guestRef.current.applyView(payload.publicState, payload.privateState, {
        rev: payload.rev,
        epoch: payload.epoch,
      });
      return;
    }
    const guest = createGuestSession({
      initialView: {
        publicState: payload.publicState,
        privateState: payload.privateState,
        rev: payload.rev,
        epoch: payload.epoch,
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
      return;
    }
    actionSeqRef.current += 1;
    const actionId = `${client.clientId}-${Date.now().toString(36)}-${actionSeqRef.current}`;
    pendingActionsRef.current.set(actionId, {
      action,
      attempts: 1,
      lastSentAt: Date.now(),
    });
    client.send('action', { kind: 'action', action, actionId }, hostId, { qos: 1 });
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
      setOnlineRooms((previous) =>
        previous.filter((room) => room.roomId !== message.roomId),
      );
      return;
    }
    const room: RoomSummary = {
      roomId: message.roomId,
      hostName: message.hostName,
      players: message.players,
      capacity: message.capacity,
      started: message.started,
      joinable: !message.started && message.players < message.capacity,
      updatedAt: message.ts,
    };
    setOnlineRooms((previous) => mergeRoomSummaries(previous, [room]));
  };

  const announceLobby = () => {
    const client = clientRef.current;
    if (!client || !isHostRef.current || !publicRoomRef.current || startedRef.current) {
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
      if (client && isHostRef.current && publicRoomRef.current) {
        client.publishLobby({ kind: 'closed', roomId: client.roomId, ts: Date.now() });
      }
    }
  };

  const startLobbyAnnounce = () => {
    stopLobbyAnnounce(false);
    if (!publicRoomRef.current) {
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
    switch (msg.type) {
      case 'hello': {
        if (!isHostRef.current) {
          return;
        }
        const existing = playersRef.current.find(
          (player) => player.clientId === msg.from,
        );
        if (startedRef.current) {
          if (existing) {
            markPresence(msg.from);
            client.send(
              'welcome',
              {
                seat: existing.seat,
                players: playersRef.current,
                started: true,
                hostId: client.clientId,
              },
              msg.from,
              { qos: 1 },
            );
            sendSeatView(client, msg.from, existing.seat);
            return;
          }
          client.send('reject', { message: '房间已开局' }, msg.from);
          return;
        }
        if (existing) {
          client.send(
            'welcome',
            {
              seat: existing.seat,
              players: playersRef.current,
              started: false,
              hostId: client.clientId,
            },
            msg.from,
            { qos: 1 },
          );
          client.send('room', { players: playersRef.current, started: false });
          return;
        }
        const seat = nextSeat(playersRef.current);
        if (seat < 0) {
          client.send('reject', { message: '房间已满' }, msg.from);
          return;
        }
        const payload = msg.payload as { name?: string };
        const next = [
          ...playersRef.current,
          { clientId: msg.from, name: payload.name || '玩家', seat },
        ].sort((left, right) => left.seat - right.seat);
        playersRef.current = next;
        setPlayers(next);
        announceLobby();
        client.send(
          'welcome',
          { seat, players: next, started: false, hostId: client.clientId },
          msg.from,
          { qos: 1 },
        );
        client.send('room', { players: next, started: false });
        return;
      }
      case 'welcome': {
        const payload = msg.payload as {
          players: OnlinePlayer[];
          started: boolean;
          hostId: string;
        };
        welcomeRef.current = true;
        startedRef.current = payload.started;
        hostIdRef.current = payload.hostId;
        playersRef.current = payload.players;
        setPlayers(payload.players);
        setSavedRoom(null);
        guestHostSeenRef.current = Date.now();
        setHostOnline(true);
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
            }),
          );
        } catch (error) {
          // 恢复信息不可写时忽略
        }
        setStatus(payload.started && guestRef.current ? 'game' : payload.started ? 'waiting' : 'room');
        return;
      }
      case 'room': {
        const payload = msg.payload as {
          players: OnlinePlayer[];
          started: boolean;
        };
        playersRef.current = payload.players;
        setPlayers(payload.players);
        return;
      }
      case 'start': {
        const payload = msg.payload as { players: OnlinePlayer[] };
        playersRef.current = payload.players;
        setPlayers(payload.players);
        if (!isHostRef.current) {
          setStatus('waiting');
        }
        return;
      }
      case 'view': {
        const payload = msg.payload as OnlineRelay | null;
        if (!payload || typeof payload !== 'object' || payload.kind !== 'view') {
          return;
        }
        applyViewPayload(payload, msg.from);
        return;
      }
      case 'view-chunk': {
        if (isHostRef.current) {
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
          buffer = { chunks: new Array(payload.total), updatedAt: now };
          viewChunksRef.current.set(payload.viewId, buffer);
        }
        buffer.chunks[payload.index] = payload;
        buffer.updatedAt = now;
        if (buffer.chunks.filter(Boolean).length !== payload.total) {
          return;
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
          return;
        }
        const sender = hostPlayersRef.current.find(
          (player) => player.clientId === msg.from,
        );
        if (!sender || !hostRef.current) {
          return;
        }
        markPresence(msg.from);
        const actionId =
          typeof payload.actionId === 'string' ? payload.actionId : null;
        if (actionId) {
          const processed = processedActionsRef.current.get(msg.from) ?? [];
          if (processed.includes(actionId)) {
            client.send(
              'ack',
              { kind: 'ack', actionId, ok: true },
              msg.from,
              { qos: 1 },
            );
            return;
          }
          processed.push(actionId);
          if (processed.length > MAX_TRACKED_ACTIONS) {
            processed.shift();
          }
          processedActionsRef.current.set(msg.from, processed);
        }
        const result = hostRef.current.receiveAction(sender.seat, payload.action);
        if (actionId) {
          client.send(
            'ack',
            {
              kind: 'ack',
              actionId,
              ok: !result?.error,
              error: result?.error,
            },
            msg.from,
            { qos: 1 },
          );
        }
        if (result?.error) {
          sendSeatView(client, msg.from, sender.seat, 1);
        }
        return;
      }
      case 'ack': {
        const payload = msg.payload as OnlineAckPayload | null;
        if (!payload || typeof payload.actionId !== 'string') {
          return;
        }
        pendingActionsRef.current.delete(payload.actionId);
        if (!payload.ok) {
          setError('操作未生效，正在重新同步对局…');
          requestSync();
        }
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
          return;
        }
        markPresence(msg.from);
        sendSeatView(client, msg.from, sender.seat, 1);
        return;
      }
      case 'ping': {
        if (isHostRef.current) {
          return;
        }
        guestHostSeenRef.current = Date.now();
        setHostOnline(true);
        lastViewAtRef.current = Date.now();
        const guestView = guestRef.current?.getView();
        const payload = msg.payload as { rev?: number; epoch?: string } | null;
        const behind =
          payload?.rev !== undefined &&
          (payload.epoch !== guestView?.epoch ||
            payload.rev > (guestView?.rev ?? Number.NEGATIVE_INFINITY));
        if (behind) {
          requestSync();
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
        if (behind) {
          sendSeatView(client, msg.from, sender.seat, 1);
        }
        return;
      }
      case 'reject': {
        const payload = msg.payload as { message: string };
        setError(payload.message);
        return;
      }
      case 'leave': {
        if (!isHostRef.current) {
          return;
        }
        const existing = playersRef.current.find((player) => player.clientId === msg.from);
        if (startedRef.current) {
          if (existing) {
            presenceRef.current.delete(msg.from);
            hostRef.current?.setConnected(existing.seat, false);
          }
          return;
        }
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
        setError('房主已离开，房间结束');
        setStatus('lobby');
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
      publicRoom?: boolean;
    },
  ) => {
    setStatus('connecting');
    setError('');
    setMessage('');
    await closeDirectory();
    // GoEasy 断开后立即 reconnect 会丢首批 view，给目录连接一个缓冲
    await new Promise((resolve) => window.setTimeout(resolve, 400));
    publicRoomRef.current = options?.publicRoom ?? publicRoom;
    const nextName = normalizePlayerName(options?.name ?? name);
    if (nextName) {
      savePlayerName(nextName);
      setSavedName(nextName);
      setName(nextName);
    }
    try {
      const client = await createOnlineClient({
        name: nextName || (host ? '房主' : '玩家'),
        roomId: roomCode,
        clientId: options?.clientId,
        onMessage: handleMessage,
        onStatus: (state, detail) => {
          if (state === 'failed') {
            setError(detail ? `网络异常：${detail}` : '网络连接异常');
          }
        },
      });
      clientRef.current = client;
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
                  }),
                  1,
                );
              }
            },
          });
          hostRef.current = restored;
          setSession(restored);
          setStatus('game');
          setHostOnline(true);
          setSavedHost(null);
          publicRoomRef.current = false;
          attachHostPersistence(restored, ordered, {
            roomId: roomCode,
            hostName: snapshot.hostName || nextName || '房主',
            hostClientId: client.clientId,
          });
          for (const guest of ordered.filter((player) => player.seat > 0)) {
            client.send(
              'welcome',
              {
                seat: guest.seat,
                players: ordered,
                started: true,
                hostId: client.clientId,
              },
              guest.clientId,
              { qos: 1 },
            );
            sendSeatView(client, guest.clientId, guest.seat);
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
            }),
          );
        } catch (error) {
          // 恢复信息不可写时忽略
        }
        setSavedRoom(null);
        setStatus('room');
        setTimeout(() => {
          if (!welcomeRef.current) {
            setError('没有找到房间，或房主不在线');
          }
        }, 3000);
      }
    } catch (connectionError) {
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

  const createRoom = () => {
    if (!canCreateRoom(name)) {
      setError('请先填写昵称');
      return;
    }
    void connectRoom(makeRoomCode(), true, { publicRoom });
  };

  const joinRoomByCode = (targetValue: string) => {
    const target = targetValue.trim();
    if (!canJoinRoom(name, target)) {
      setError(
        canCreateRoom(name) ? `请输入 ${ROOM_CODE_LENGTH} 位房间码` : '请先填写昵称',
      );
      return;
    }
    setJoinCode(target);
    void connectRoom(target, false);
  };

  const joinRoom = () => joinRoomByCode(joinCode);

  useEffect(() => {
    if (autoHandledRef.current || status !== 'lobby') {
      return;
    }
    const action = autoActionRef.current;
    if (!action) {
      return;
    }
    autoHandledRef.current = true;
    try {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}#/online`,
      );
    } catch (error) {
      // 地址栏不可写时忽略
    }
    if (action === 'create') {
      if (canCreateRoom(name)) {
        createRoom();
      }
    } else if (canJoinRoom(name, joinCode)) {
      void connectRoom(joinCode, false);
    }
  }, [status, joinCode]);

  const startGame = () => {
    const client = clientRef.current;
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
            }),
            1,
          );
        }
      },
    });
    hostRef.current = host;
    setSession(host);
    setStatus('game');
    setHostOnline(true);
    setSavedHost(null);
    attachHostPersistence(host, ordered, {
      roomId: client.roomId,
      hostName: ordered[0]?.name ?? '房主',
      hostClientId: client.clientId,
    });
    startHostPresence(ordered);
  };

  const leave = () => {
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
    hostUnsubRef.current?.();
    hostUnsubRef.current = null;
    pendingActionsRef.current.clear();
    processedActionsRef.current.clear();
    viewChunksRef.current.clear();
    lastViewAtRef.current = 0;
    lastSyncAtRef.current = 0;
    stopLobbyAnnounce(true);
    setSavedRoom(null);
    setSavedHost(null);
    if (isHostRef.current && startedRef.current) {
      clientRef.current?.send('host-left', {});
    }
    clientRef.current?.leave();
    clientRef.current = null;
    hostRef.current = null;
    guestRef.current = null;
    setSession(null);
    setStatus('lobby');
    setPlayers([]);
    playersRef.current = [];
    hostPlayersRef.current = [];
    isHostRef.current = false;
    startedRef.current = false;
    setHostOnline(true);
    window.location.hash = '#/';
  };

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('ssap.online');
      if (raw) {
        const parsed = JSON.parse(raw) as {
          roomId?: string;
          clientId?: string;
          name?: string;
        };
        if (parsed.roomId && parsed.clientId) {
          setSavedRoom({
            roomId: parsed.roomId,
            clientId: parsed.clientId,
            name: parsed.name ?? '',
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
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    heartbeatRef.current = window.setInterval(() => {
      if (isHostRef.current || !startedRef.current || !guestRef.current) {
        return;
      }
      setHostOnline(isPresenceOnline(guestHostSeenRef.current));
    }, 5000);
    return () => {
      if (heartbeatRef.current !== null) {
        window.clearInterval(heartbeatRef.current);
        heartbeatRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const watchdog = window.setInterval(() => {
      if (isHostRef.current || !startedRef.current) {
        return;
      }
      if (Date.now() - lastViewAtRef.current > VIEW_SILENCE_MS) {
        requestSync();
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
          setError('操作未确认，正在重新同步对局…');
          requestSync();
          continue;
        }
        pending.attempts += 1;
        pending.lastSentAt = now;
        client.send(
          'action',
          { kind: 'action', action: pending.action, actionId },
          hostId,
          { qos: 1 },
        );
      }
    }, 600);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        requestSync();
      }
    };
    const onOnline = () => requestSync();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      window.clearInterval(watchdog);
      window.clearInterval(retry);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const copy = (text: string) => {
    window.prompt('复制以下内容', text);
  };

  useEffect(() => {
    publicRoomRef.current = publicRoom;
  }, [publicRoom]);

  useEffect(() => {
    if (status !== 'lobby' || !isOnlineConfigured) {
      return undefined;
    }
    let cancelled = false;
    setOnlineRoomsLoading(true);
    const timer = window.setTimeout(() => {
      // 房间连接 leave 后要等 GoEasy 真正断开，再挂大厅目录
      const creation = createOnlineDirectory({
        onMessage: handleLobbyMessage,
        onStatus: (state, detail) => {
          if (state === 'failed') {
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
          if (!cancelled) {
            setOnlineRoomsLoading(false);
            setOnlineRoomsError('房间列表暂不可用，仍可用房间码');
          }
        })
        .finally(() => {
          if (directoryConnectRef.current === creation) {
            directoryConnectRef.current = null;
          }
        });
    }, 700);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      void closeDirectory();
    };
  }, [status]);

  useEffect(() => {
    if (status !== 'lobby') {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setOnlineRooms((previous) => pruneRoomSummaries(previous));
    }, 5000);
    return () => window.clearInterval(timer);
  }, [status]);

  if (status === 'game' && session) {
    return (
      <GameTable
        session={session}
        title={`在线 · 房间 ${code}`}
        onExit={leave}
        connectionNotice={!hostOnline ? '房主连接中断，正在等待恢复…' : ''}
      />
    );
  }

  const address = (() => {
    try {
      return window.location.origin;
    } catch (error) {
      return '';
    }
  })();

  return (
    <div className="lan-page desk-scene">
      <header className="gt-top">
        <a className="gt-back" href="#/">
          ← {UI.backHome}
        </a>
        <div className="gt-room">{UI.onlineTitle}</div>
        <div className="gt-tools">
          <ThemeSwitch />
        </div>
      </header>

      <main className="lan-paper">
        <div className="lan-head">
          <div className="lan-eyebrow">ONLINE PLAY</div>
          <h1>{UI.onlineTitle}</h1>
          <p>房间码邀请，远程朋友也能一起玩。房主是权威，其他人只发送操作。</p>
        </div>

        {status === 'unconfigured' && (
          <div className="lan-error">
            <p className="lan-error-text">未配置 GoEasy AppKey，在线联机不可用。</p>
            <p className="lan-note">
              在项目根目录的 <code>.env.local</code> 中设置{' '}
              <code>VITE_GOEASY_APPKEY</code>，然后重新构建。
            </p>
            <a className="paper-btn" href="#/">
              返回大厅
            </a>
          </div>
        )}

        {status === 'connecting' && <p className="lan-note">正在连接在线服务…</p>}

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
            <label className="room-public">
              <input
                type="checkbox"
                checked={publicRoom}
                onChange={(event) => setPublicRoom(event.target.checked)}
              />
              <span>
                <b>公开到房间列表</b>
                <br />
                同一在线服务的玩家可看到并加入；不公开则仍可用房间码邀请
              </span>
            </label>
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
              disabled={!canCreateRoom(name)}
            >
              创建房间
            </button>

            <div className="lan-divider">或加入已有房间</div>
            <div className="lan-join">
              <input
                className="field field--line"
                value={joinCode}
                maxLength={6}
                inputMode="numeric"
                placeholder="6 位房间码"
                onChange={(event) => setJoinCode(event.target.value.replace(/\D/g, ''))}
              />
              <button
                type="button"
                className="paper-btn paper-btn--ghost"
                onClick={joinRoom}
                disabled={!canJoinRoom(name, joinCode)}
              >
                加入
              </button>
            </div>
            {error && <p className="lan-error-text">{error}</p>}
            <RoomListSection
              rooms={onlineRooms}
              loading={onlineRoomsLoading}
              error={onlineRoomsError}
              onJoin={(room) => joinRoomByCode(room.roomId)}
              emptyText="暂无公开房间，创建一个或用房间码加入"
              mode="online"
            />
          </div>
        )}

        {status === 'room' && (
          <div className="lan-room">
            <div className="lan-code-label">房间码</div>
            <div className="lan-code">{code}</div>
            <div className="lan-actions">
              <button type="button" className="paper-btn paper-btn--ghost" onClick={() => copy(code)}>
                复制房间码
              </button>
              <button
                type="button"
                className="paper-btn paper-btn--ghost"
                onClick={() => copy(`${address}/?code=${code}#/online`)}
              >
                复制邀请链接
              </button>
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
              <button
                type="button"
                className="paper-btn"
                disabled={players.length < 2}
                onClick={startGame}
              >
                {players.length < 2 ? '等待至少 2 人' : '开始游戏'}
              </button>
            ) : (
              <p className="lan-note">等待房主开始…</p>
            )}

            <button type="button" className="paper-btn paper-btn--ghost" onClick={leave}>
              退出房间
            </button>
            {message && <p className="lan-note">{message}</p>}
            {error && <p className="lan-error-text">{error}</p>}
          </div>
        )}

        {status === 'waiting' && (
          <div className="lan-waiting">
            <p className="lan-note">房主正在发牌…</p>
            <p className="lan-note">若长时间未进入，请让房主重新开始。</p>
          </div>
        )}
      </main>
    </div>
  );
}