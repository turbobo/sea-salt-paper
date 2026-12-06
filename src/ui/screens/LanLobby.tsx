import { useEffect, useRef, useState } from 'react';
import { PageFrame } from '../components/PageFrame';
import { RoomEntryForm, RoomRecovery, WaitingRoom, type RoomEntryMode } from '../components/RoomLobbyView';
import { RoomListSection } from '../components/RoomList';
import { readEntryQuery } from '../entry-query';
import { buildRoomInviteUrl } from '../room-invite';
import { GameTable } from './GameTable';
import { createLanClient, type LanClient } from '../../net/lan-client';
import { isGameRelay, type LanPlayer, type ServerMessage } from '../../net/lan-protocol';
import type { RoomSummary } from '../../net/room-summary';
import {
  createGuestSession,
  createHostSession,
  type GuestSession,
  type HostSession,
} from '../../net/session-adapters';
import type { GameSession } from '../../net/game-session';
import {
  clearHostSnapshot,
  isPageReload,
  readHostSnapshot,
  saveHostSnapshot,
  type HostSnapshot,
} from '../../net/host-snapshot';
import {
  clearPendingLanHost,
  readPendingLanHost,
  savePendingLanHost,
  type PendingLanHost,
} from '../../net/lan-host-pending';
import {
  clearPlayerName,
  readPlayerName,
  makeGuestName,
  normalizePlayerName,
  savePlayerName,
} from '../player-name';
import {
  canCreateRoom,
  canJoinRoom,
  ROOM_CODE_LENGTH,
} from '../lobby-validation';
import { toUserError } from '../error-copy';
import { UI } from '../i18n/strings.zh';
import { isLanOrigin } from '../lan-origin';
import { rulesForMode } from '../game-mode';
import type { StealMode } from '../../core/cards';

type Status = 'connecting' | 'lobby' | 'room' | 'waiting' | 'game' | 'error' | 'unsupported';

interface LanGuestSave {
  roomId: string;
  token: string;
  name: string;
}

const LAN_GUEST_KEY = 'ssap.lan.guest';
const RECONNECT_DELAYS = [1000, 2000, 4000, 8000, 15000];

function readSavedGuest(): LanGuestSave | null {
  try {
    const raw = sessionStorage.getItem(LAN_GUEST_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<LanGuestSave>;
    if (
      typeof parsed.roomId === 'string' &&
      typeof parsed.token === 'string' &&
      typeof parsed.name === 'string'
    ) {
      return { roomId: parsed.roomId, token: parsed.token, name: parsed.name };
    }
  } catch (error) {
    // 忽略损坏的恢复信息
  }
  return null;
}

function writeSavedGuest(value: LanGuestSave | null): void {
  try {
    if (value) {
      sessionStorage.setItem(LAN_GUEST_KEY, JSON.stringify(value));
    } else {
      sessionStorage.removeItem(LAN_GUEST_KEY);
    }
  } catch (error) {
    // 恢复信息不可写时忽略
  }
}

export function LanLobby() {
  const lanAvailable = isLanOrigin();
  const [status, setStatus] = useState<Status>(
    lanAvailable ? 'connecting' : 'unsupported',
  );
  const [name, setName] = useState(readPlayerName);
  const [savedName, setSavedName] = useState(readPlayerName);
  const entryQueryRef = useRef(
    readEntryQuery(window.location.search, window.location.hash),
  );
  const [joinCode, setJoinCode] = useState(() => entryQueryRef.current.code ?? '');
  const autoJoinHandledRef = useRef(false);
  const [entryMode, setEntryMode] = useState<RoomEntryMode>(() => joinCode ? 'join' : 'create');
  const [code, setCode] = useState('');
  const [extraMode, setExtraMode] = useState(false);
  const [stealMode, setStealMode] = useState<StealMode>('veil');
  const extraModeRef = useRef(extraMode);
  extraModeRef.current = extraMode;
  const stealModeRef = useRef(stealMode);
  stealModeRef.current = stealMode;
  const [players, setPlayers] = useState<LanPlayer[]>([]);
  const [isHost, setIsHost] = useState(false);
  const [session, setSession] = useState<GameSession | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [gameNotice, setGameNotice] = useState<{ id: number; text: string } | null>(
    null,
  );
  const [savedHost, setSavedHost] = useState<HostSnapshot | null>(() =>
    readHostSnapshot('lan'),
  );
  const [savedGuest, setSavedGuest] = useState<LanGuestSave | null>(() =>
    readSavedGuest(),
  );
  const pendingHostRef = useRef<PendingLanHost | null>(readPendingLanHost());
  const pendingResumeRef = useRef(false);
  const [hostOnline, setHostOnline] = useState(true);
  const [socketNotice, setSocketNotice] = useState('');
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState('');

  const clientRef = useRef<LanClient | null>(null);
  const socketOpenRef = useRef(false);
  const clientIdRef = useRef('');
  const hostIdRef = useRef('');
  const codeRef = useRef('');
  const hostTokenRef = useRef('');
  const hostRef = useRef<HostSession | null>(null);
  const guestRef = useRef<GuestSession | null>(null);
  const hostPlayersRef = useRef<LanPlayer[]>([]);
  const roomPlayersRef = useRef<LanPlayer[]>([]);
  const hostUnsubRef = useRef<(() => void) | null>(null);
  const pendingSnapshotRef = useRef<HostSnapshot | null>(null);
  const savedHostRef = useRef(savedHost);
  const savedGuestRef = useRef(savedGuest);
  const pendingGuestRef = useRef<LanGuestSave | null>(null);
  const connectClientRef = useRef<() => void>(() => undefined);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const manualCloseRef = useRef(false);
  const inRoomRef = useRef(false);

  const updatePlayers = (next: LanPlayer[]) => {
    roomPlayersRef.current = next;
    setPlayers(next);
  };

  const storeGuest = (value: LanGuestSave | null) => {
    savedGuestRef.current = value;
    writeSavedGuest(value);
  };

  const attachHostPersistence = (
    host: HostSession,
    nextPlayers: LanPlayer[],
    roomCode: string,
    hostName: string,
  ) => {
    hostUnsubRef.current?.();
    const persist = () => {
      saveHostSnapshot({
        v: 1,
        kind: 'lan',
        roomId: roomCode,
        hostName,
        hostToken: hostTokenRef.current,
        players: nextPlayers.map((player) => ({
          clientId: player.clientId,
          name: player.name,
          seat: player.seat ?? 0,
        })),
        gameState: host.exportState(),
        savedAt: Date.now(),
      });
    };
    persist();
    hostUnsubRef.current = host.subscribe(persist);
  };

  const applyPlayerConnections = (nextPlayers: LanPlayer[]) => {
    const host = hostRef.current;
    if (!host) {
      return;
    }
    for (const player of nextPlayers) {
      if (player.seat !== null) {
        host.setConnected(player.seat, player.connected !== false);
      }
    }
  };

  const sendSeatViews = (nextPlayers: LanPlayer[]) => {
    const host = hostRef.current;
    if (!host) {
      return;
    }
    for (const player of nextPlayers) {
      if (player.seat === null || player.seat === 0 || player.connected === false) {
        continue;
      }
      const view = host.getSeatView(player.seat);
      if (view) {
        clientRef.current?.send({
          type: 'relay',
          to: player.clientId,
          data: {
            kind: 'view',
            publicState: view.publicState,
            privateState: view.privateState,
          },
        });
      }
    }
  };

  const startSession = (nextPlayers: LanPlayer[]) => {
    setGameNotice(null);
    const self = nextPlayers.find((player) => player.clientId === clientIdRef.current);
    if (self?.seat === 0) {
      const ordered = [...nextPlayers].sort(
        (left, right) => (left.seat ?? 0) - (right.seat ?? 0),
      );
      hostPlayersRef.current = ordered;
      roomPlayersRef.current = ordered;
      const host = createHostSession({
        names: ordered.map((player) => player.name),
        rules: { ...rulesForMode(extraModeRef.current), stealMode: stealModeRef.current },
        sendToSeat: (seat, data) => {
          const target = roomPlayersRef.current.find(
            (player) => player.seat === seat && player.connected !== false,
          );
          if (target) {
            clientRef.current?.send({ type: 'relay', to: target.clientId, data });
          }
        },
      });
      hostRef.current = host;
      setSession(host);
      setStatus('game');
      setHostOnline(true);
      setSavedHost(null);
      pendingSnapshotRef.current = null;
      attachHostPersistence(host, ordered, codeRef.current, self.name);
      clearPendingLanHost();
      pendingHostRef.current = null;
      pendingResumeRef.current = false;
      return;
    }
    setStatus('waiting');
  };

  const handleMessage = (msg: ServerMessage) => {
    switch (msg.type) {
      case 'lan-info':
        setLanUrls(msg.urls);
        break;
      case 'room-list':
        setRooms(msg.rooms);
        setRoomsLoading(false);
        setRoomsError('');
        break;
      case 'created':
        clientIdRef.current = msg.clientId;
        codeRef.current = msg.code;
        hostTokenRef.current = msg.token;
        reconnectAttemptsRef.current = 0;
        setSocketNotice('');
        clearHostSnapshot();
        savedHostRef.current = null;
        pendingSnapshotRef.current = null;
        storeGuest(null);
        setSavedGuest(null);
        inRoomRef.current = true;
        setIsHost(true);
        setCode(msg.code);
        setSavedHost(null);
        const pendingHost = {
          roomId: msg.code,
          hostToken: msg.token,
          hostName: msg.name || name.trim() || '房主',
          savedAt: Date.now(),
        };
        savePendingLanHost(pendingHost);
        pendingHostRef.current = pendingHost;
        pendingResumeRef.current = false;
        setStatus('room');
        break;
      case 'joined':
        clientIdRef.current = msg.clientId;
        hostIdRef.current = msg.hostId;
        codeRef.current = msg.code;
        reconnectAttemptsRef.current = 0;
        setSocketNotice('');
        clearHostSnapshot();
        savedHostRef.current = null;
        pendingSnapshotRef.current = null;
        const self = msg.players.find((player) => player.clientId === msg.clientId);
        storeGuest({
          roomId: msg.code,
          token: msg.token,
          name: self?.name ?? name.trim(),
        });
        pendingGuestRef.current = null;
        setSavedGuest(null);
        inRoomRef.current = true;
        setIsHost(false);
        setCode(msg.code);
        updatePlayers(msg.players);
        setHostOnline(true);
        setSavedHost(null);
        setStatus('room');
        break;
      case 'resumed-guest': {
        clientIdRef.current = msg.clientId;
        hostIdRef.current = msg.hostId;
        codeRef.current = msg.code;
        reconnectAttemptsRef.current = 0;
        setSocketNotice('');
        setIsHost(false);
        setCode(msg.code);
        updatePlayers(msg.players);
        setHostOnline(true);
        const self = msg.players.find((player) => player.clientId === msg.clientId);
        storeGuest({
          roomId: msg.code,
          token: msg.token,
          name: self?.name ?? savedGuestRef.current?.name ?? name.trim(),
        });
        pendingGuestRef.current = null;
        setSavedGuest(null);
        inRoomRef.current = true;
        setStatus(
          msg.started ? (guestRef.current ? 'game' : 'waiting') : 'room',
        );
        break;
      }
      case 'resumed': {
        clientIdRef.current = msg.clientId;
        hostIdRef.current = msg.hostId;
        codeRef.current = msg.code;
        hostTokenRef.current = msg.token;
        reconnectAttemptsRef.current = 0;
        setSocketNotice('');
        setIsHost(true);
        setCode(msg.code);
        updatePlayers(msg.players);
        setHostOnline(true);
        hostTokenRef.current = msg.token;
        const ordered = [...msg.players].sort(
          (left, right) => (left.seat ?? 0) - (right.seat ?? 0),
        );
        if (!msg.started) {
          const pendingHost = {
            roomId: msg.code,
            hostToken: msg.token,
            hostName:
              ordered.find((player) => player.clientId === msg.clientId)?.name ||
              pendingHostRef.current?.hostName ||
              name.trim() ||
              '房主',
            savedAt: Date.now(),
          };
          savePendingLanHost(pendingHost);
          pendingHostRef.current = pendingHost;
          pendingResumeRef.current = false;
          hostPlayersRef.current = ordered;
          roomPlayersRef.current = ordered;
          inRoomRef.current = true;
          setStatus('room');
          break;
        }
        clearPendingLanHost();
        pendingHostRef.current = null;
        if (hostRef.current && msg.started) {
          hostPlayersRef.current = ordered;
          roomPlayersRef.current = ordered;
          pendingSnapshotRef.current = null;
          setStatus('game');
          attachHostPersistence(
            hostRef.current,
            ordered,
            msg.code,
            ordered[0]?.name ?? name,
          );
          applyPlayerConnections(ordered);
          sendSeatViews(ordered);
          break;
        }
        const snapshot = pendingSnapshotRef.current ?? savedHostRef.current;
        if (!snapshot || !msg.started || ordered.length < 2) {
          pendingSnapshotRef.current = null;
          savedHostRef.current = null;
          clearHostSnapshot();
          setSavedHost(null);
          setError('没有可恢复的对局数据');
          setStatus('lobby');
          break;
        }
        pendingSnapshotRef.current = null;
        savedHostRef.current = null;
        setSavedHost(null);
        hostPlayersRef.current = ordered;
        roomPlayersRef.current = ordered;
        const host = createHostSession({
          names: ordered.map((player) => player.name),
          initialState: snapshot.gameState,
          sendToSeat: (seat, data) => {
            const target = roomPlayersRef.current.find(
              (player) => player.seat === seat && player.connected !== false,
            );
            if (target) {
              clientRef.current?.send({ type: 'relay', to: target.clientId, data });
            }
          },
        });
        hostRef.current = host;
        setSession(host);
        setStatus('game');
        attachHostPersistence(host, ordered, msg.code, snapshot.hostName);
        applyPlayerConnections(ordered);
        break;
      }
      case 'room-info':
        reconnectAttemptsRef.current = 0;
        setSocketNotice('');
        updatePlayers(msg.players);
        if (hostRef.current) {
          applyPlayerConnections(msg.players);
          sendSeatViews(msg.players);
        }
        break;
      case 'host-status':
        setHostOnline(msg.connected);
        hostIdRef.current = msg.hostId;
        updatePlayers(msg.players);
        break;
      case 'started':
        updatePlayers(msg.players);
        startSession(msg.players);
        break;
      case 'relay': {
        if (!isGameRelay(msg.data)) {
          break;
        }
        const data = msg.data;
        if (data.kind === 'view') {
          reconnectAttemptsRef.current = 0;
          setSocketNotice('');
          if (guestRef.current) {
            guestRef.current.applyView(data.publicState, data.privateState, {
              rev: data.rev,
              epoch: data.epoch,
            });
          } else {
            const guest = createGuestSession({
              initialView: {
                publicState: data.publicState,
                privateState: data.privateState,
                rev: data.rev,
                epoch: data.epoch,
              },
              sendAction: (action) => {
                const hostId = hostIdRef.current;
                if (hostId) {
                  clientRef.current?.send({
                    type: 'relay',
                    to: hostId,
                    data: { kind: 'action', action },
                  });
                }
              },
            });
            guestRef.current = guest;
            setSession(guest);
            setStatus('game');
          }
        } else if (data.kind === 'action') {
          const sender = roomPlayersRef.current.find(
            (player) => player.clientId === msg.from,
          );
          const host = hostRef.current;
          if (sender && sender.seat !== null && host) {
            const result = host.receiveAction(sender.seat, data.action);
            if (result.error) {
              clientRef.current?.send({
                type: 'relay',
                to: msg.from,
                data: { kind: 'error', message: toUserError(result.error) },
              });
              const view = host.getSeatView(sender.seat);
              if (view) {
                clientRef.current?.send({
                  type: 'relay',
                  to: msg.from,
                  data: {
                    kind: 'view',
                    publicState: view.publicState,
                    privateState: view.privateState,
                    rev: view.rev,
                    epoch: view.epoch,
                  },
                });
              }
            }
          }
        } else {
          const text = data.message || '操作没有完成，请重试';
          setError(text);
          setGameNotice((previous) => ({ id: (previous?.id ?? 0) + 1, text }));
        }
        break;
      }
      case 'error':
        setSocketNotice('');
        if (pendingGuestRef.current) {
          pendingGuestRef.current = null;
          inRoomRef.current = false;
          storeGuest(null);
          setSavedGuest(null);
          setStatus('lobby');
        }
        if (pendingSnapshotRef.current) {
          pendingSnapshotRef.current = null;
          savedHostRef.current = null;
          clearHostSnapshot();
          setSavedHost(null);
          setStatus('lobby');
        }
        if (pendingResumeRef.current) {
          pendingResumeRef.current = false;
          pendingHostRef.current = null;
          clearPendingLanHost();
          setStatus('lobby');
        }
        setError(msg.message);
        break;
      case 'host-left':
        setError('房主已离开，房间结束');
        reconnectAttemptsRef.current = 5;
        setSocketNotice('');
        inRoomRef.current = false;
        storeGuest(null);
        setSavedGuest(null);
        clearPendingLanHost();
        pendingHostRef.current = null;
        pendingResumeRef.current = false;
        setSession(null);
        hostRef.current = null;
        guestRef.current = null;
        setStatus('lobby');
        break;
      default:
        break;
    }
  };

  useEffect(() => {
    if (!lanAvailable) {
      setStatus('unsupported');
      return;
    }
    let disposed = false;

    const scheduleReconnect = () => {
      if (disposed || manualCloseRef.current) {
        return;
      }
      const attempt = reconnectAttemptsRef.current;
      if (attempt >= RECONNECT_DELAYS.length) {
        setSocketNotice('');
        setError('连接已断开，请确认局域网服务仍在运行');
        setStatus('error');
        return;
      }
      reconnectAttemptsRef.current = attempt + 1;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        if (!disposed && !manualCloseRef.current) {
          connectClientRef.current();
        }
      }, RECONNECT_DELAYS[attempt]);
    };

    const connect = () => {
      const client = createLanClient({
        onOpen: () => {
          socketOpenRef.current = true;
          if (hostRef.current) {
            setSocketNotice('正在恢复连接…');
            const token = hostTokenRef.current || savedHostRef.current?.hostToken;
            if (token) {
              clientRef.current?.send({
                type: 'resume-host',
                code: codeRef.current,
                token,
                name: hostPlayersRef.current[0]?.name ?? '房主',
              });
              return;
            }
          }
          const pendingHost = pendingHostRef.current;
          if (pendingHost) {
            pendingResumeRef.current = true;
            setSocketNotice('正在恢复房间…');
            clientRef.current?.send({
              type: 'resume-host',
              code: pendingHost.roomId,
              token: pendingHost.hostToken,
              name: pendingHost.hostName,
            });
            return;
          }
          const snapshot = savedHostRef.current;
          if (snapshot?.hostToken && isPageReload()) {
            pendingSnapshotRef.current = snapshot;
            setStatus('connecting');
            clientRef.current?.send({
              type: 'resume-host',
              code: snapshot.roomId,
              token: snapshot.hostToken,
              name: snapshot.hostName,
            });
            return;
          }
          const guest = savedGuestRef.current;
          if (
            guest?.token &&
            (guestRef.current || inRoomRef.current || isPageReload())
          ) {
            pendingGuestRef.current = guest;
            if (guestRef.current) {
              setSocketNotice('正在恢复连接…');
            } else {
              setStatus('connecting');
            }
            clientRef.current?.send({
              type: 'resume-guest',
              code: guest.roomId,
              token: guest.token,
              name: guest.name,
            });
            return;
          }
          reconnectAttemptsRef.current = 0;
          setSocketNotice('');
          setStatus('lobby');
        },
        onClose: () => {
          socketOpenRef.current = false;
          if (disposed || manualCloseRef.current) {
            return;
          }
          const canResume = Boolean(
            savedGuestRef.current?.token ||
              hostRef.current ||
              savedHostRef.current?.hostToken ||
              pendingHostRef.current,
          );
          if (canResume) {
            setSocketNotice('连接中断，正在重连…');
            scheduleReconnect();
            return;
          }
          setError('连接已断开，请确认局域网服务仍在运行');
          setStatus('error');
        },
        onMessage: handleMessage,
      });
      clientRef.current = client;
    };

    connectClientRef.current = connect;
    connect();
    return () => {
      disposed = true;
      manualCloseRef.current = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      hostUnsubRef.current?.();
      hostUnsubRef.current = null;
      clientRef.current?.close();
    };
  }, []);

  const rememberName = () => {
    const saved = savePlayerName(name);
    setSavedName(saved);
    if (saved && saved !== name) {
      setName(saved);
    }
  };

  const createRoom = () => {
    setError('');
    setMessage('');
    if (!canCreateRoom(name)) {
      setError('请先填写昵称');
      return;
    }
    rememberName();
    if (!socketOpenRef.current) {
      setError('局域网服务连接已断开，请点击「重试连接」');
      return;
    }
    clientRef.current?.send({ type: 'create', name: name.trim() });
  };

  const joinRoomByCode = (targetValue: string) => {
    const target = targetValue.trim();
    if (!canJoinRoom(name, target)) {
      setError(
        canCreateRoom(name) ? `请输入 ${ROOM_CODE_LENGTH} 位房间码` : '请先填写昵称',
      );
      return;
    }
    setError('');
    setMessage('');
    setJoinCode(target);
    rememberName();
    if (!socketOpenRef.current) {
      setError('局域网服务连接已断开，请点击「重试连接」');
      return;
    }
    clientRef.current?.send({ type: 'join', code: target, name: name.trim() });
  };

  const joinRoom = () => joinRoomByCode(joinCode);

  useEffect(() => {
    if (autoJoinHandledRef.current || status !== 'lobby') {
      return;
    }
    const query = entryQueryRef.current;
    if (!query.autoJoin || !query.code) {
      return;
    }
    if (!canJoinRoom(name, query.code)) {
      if (!query.code || normalizePlayerName(name)) {
        return;
      }
      const guestName = savePlayerName(makeGuestName());
      setName(guestName);
      setSavedName(guestName);
      return;
    }
    autoJoinHandledRef.current = true;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('join');
      url.hash = '#/lan';
      window.history.replaceState(null, '', url.href);
    } catch (error) {
      // 地址栏不可写时忽略
    }
    joinRoomByCode(query.code);
  }, [status, name]);

  useEffect(() => {
    if (status !== 'lobby') {
      return undefined;
    }
    setRoomsLoading(true);
    const request = () => {
      clientRef.current?.send({ type: 'list-rooms' });
    };
    request();
    const timer = window.setInterval(request, 2000);
    return () => window.clearInterval(timer);
  }, [status]);

  const startGame = () => {
    clientRef.current?.send({ type: 'start' });
  };

  const leave = () => {
    manualCloseRef.current = true;
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    clearHostSnapshot();
    clearPendingLanHost();
    pendingHostRef.current = null;
    pendingResumeRef.current = false;
    hostUnsubRef.current?.();
    hostUnsubRef.current = null;
    savedHostRef.current = null;
    setSavedHost(null);
    storeGuest(null);
    setSavedGuest(null);
    pendingGuestRef.current = null;
    inRoomRef.current = false;
    clientRef.current?.send({ type: 'leave' });
    clientRef.current?.close();
    hostRef.current = null;
    guestRef.current = null;
    hostPlayersRef.current = [];
    roomPlayersRef.current = [];
    hostTokenRef.current = '';
    setSession(null);
    setHostOnline(true);
    window.location.hash = '#/';
  };

  const retryConnection = () => {
    manualCloseRef.current = false;
    reconnectAttemptsRef.current = 0;
    setError('');
    setSocketNotice('');
    setStatus('connecting');
    connectClientRef.current();
  };

  if (status === 'game' && session) {
    return (
      <GameTable
        session={session}
        title={`局域网 · 房间 ${code}`}
        onExit={leave}
        connectionNotice={
          socketNotice || (!hostOnline ? '房主连接中断，正在等待恢复…' : '')
        }
        remoteNotice={gameNotice ?? undefined}
      />
    );
  }

  const address = (() => {
    try {
      const origin = window.location.origin;
      // 本机以 localhost 打开时，给访客展示服务器广播的局域网地址（物理网卡）
      if (
        (origin.includes('localhost') || origin.includes('127.0.0.1')) &&
        lanUrls.length > 0 &&
        lanUrls[0]
      ) {
        return lanUrls[0];
      }
      return origin;
    } catch (error) {
      return '';
    }
  })();

  const lanInviteUrl = code
    ? buildRoomInviteUrl(address, 'lan', code, { autoJoin: true })
    : '';

  const inRoom = status === 'room' || status === 'waiting';

  return (
    <PageFrame title={inRoom ? '局域网房间' : UI.lanTitle}
      onBack={inRoom ? leave : undefined} backLabel={inRoom ? '退出房间' : undefined}>
      {status === 'unsupported' && (
        <section className="screen-card screen-stack">
          <p>从电脑上的局域网服务打开游戏，手机和电脑需连接同一 Wi-Fi。</p>
          <a className="paper-btn" href="#/online">去在线联机</a>
          <details className="screen-disclosure">
            <summary>如何启动局域网服务</summary>
            <p className="screen-address">在电脑运行 <code>npm run lan</code>，再用终端显示的局域网地址打开游戏。</p>
          </details>
        </section>
      )}

      {status === 'connecting' && <p className="screen-card screen-note" role="status">正在连接局域网服务…</p>}
      {status === 'error' && (
        <section className="screen-card screen-stack">
          <p className="screen-error" role="alert">{error}</p>
          <p className="screen-note">确认电脑上的局域网服务已启动，且设备连在同一 Wi-Fi。</p>
          <button type="button" className="paper-btn" onClick={retryConnection}>重试连接</button>
        </section>
      )}

      {status === 'lobby' && (
        <RoomEntryForm
          mode={entryMode}
          onModeChange={setEntryMode}
          name={name}
          onNameChange={(value) => {
            setName(value);
            setSavedName(savePlayerName(value));
          }}
          onNameBlur={rememberName}
          onForgetName={savedName ? () => {
            clearPlayerName();
            setSavedName('');
          } : undefined}
          code={joinCode}
          onCodeChange={setJoinCode}
          canCreate={canCreateRoom(name)}
          canJoin={canJoinRoom(name, joinCode)}
          onCreate={createRoom}
          onJoin={joinRoom}
          error={error}
          recovery={savedHost ? (
            <RoomRecovery title={'继续主持房间 ' + savedHost.roomId} disabled={!savedHost.hostToken}
              onResume={() => {
                pendingSnapshotRef.current = savedHost;
                setStatus('connecting');
                clientRef.current?.send({
                  type: 'resume-host', code: savedHost.roomId,
                  token: savedHost.hostToken ?? '', name: savedHost.hostName,
                });
              }}
              onForget={() => {
                clearHostSnapshot();
                savedHostRef.current = null;
                setSavedHost(null);
              }} />
          ) : savedGuest ? (
            <RoomRecovery title={'继续房间 ' + savedGuest.roomId}
              onResume={() => {
                pendingGuestRef.current = savedGuest;
                setStatus('connecting');
                clientRef.current?.send({
                  type: 'resume-guest', code: savedGuest.roomId,
                  token: savedGuest.token, name: savedGuest.name,
                });
              }}
              onForget={() => {
                storeGuest(null);
                setSavedGuest(null);
              }} />
          ) : undefined}
          rooms={<RoomListSection rooms={rooms} loading={roomsLoading} error={roomsError}
            onJoin={(room) => {
              setEntryMode('join');
              setJoinCode(room.roomId);
              joinRoomByCode(room.roomId);
            }} emptyText="暂无附近房间" mode="lan" />}
        />
      )}

      {status === 'room' && (
        <WaitingRoom code={code} inviteUrl={lanInviteUrl} players={players} selfId={clientIdRef.current}
          hostId={isHost ? clientIdRef.current : hostIdRef.current}
          isHost={isHost} extraMode={extraMode} onExtraMode={setExtraMode}
          stealMode={stealMode} onStealMode={setStealMode} onStart={startGame}
          inviteOptions={<details className="screen-disclosure"><summary>局域网地址</summary><p className="screen-address">{address}</p></details>}
          message={message} error={error} />
      )}

      {status === 'waiting' && <p className="screen-card screen-note" role="status">房主正在发牌…</p>}
    </PageFrame>
  );
}
