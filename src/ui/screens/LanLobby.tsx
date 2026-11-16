import { useEffect, useRef, useState } from 'react';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { GameTable } from './GameTable';
import { createLanClient, type LanClient } from '../../net/lan-client';
import { isGameRelay, type LanPlayer, type ServerMessage } from '../../net/lan-protocol';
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
  clearPlayerName,
  readPlayerName,
  savePlayerName,
} from '../player-name';
import {
  canCreateRoom,
  canJoinRoom,
  ROOM_CODE_LENGTH,
} from '../lobby-validation';
import { UI } from '../i18n/strings.zh';

type Status = 'connecting' | 'lobby' | 'room' | 'waiting' | 'game' | 'error';

export function LanLobby() {
  const [status, setStatus] = useState<Status>('connecting');
  const [name, setName] = useState(readPlayerName);
  const [savedName, setSavedName] = useState(readPlayerName);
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
  const [players, setPlayers] = useState<LanPlayer[]>([]);
  const [isHost, setIsHost] = useState(false);
  const [session, setSession] = useState<GameSession | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [savedHost, setSavedHost] = useState<HostSnapshot | null>(() =>
    readHostSnapshot('lan'),
  );
  const [hostOnline, setHostOnline] = useState(true);

  const clientRef = useRef<LanClient | null>(null);
  const clientIdRef = useRef('');
  const hostIdRef = useRef('');
  const codeRef = useRef('');
  const hostTokenRef = useRef('');
  const hostRef = useRef<HostSession | null>(null);
  const guestRef = useRef<GuestSession | null>(null);
  const hostPlayersRef = useRef<LanPlayer[]>([]);
  const hostUnsubRef = useRef<(() => void) | null>(null);
  const pendingSnapshotRef = useRef<HostSnapshot | null>(null);
  const savedHostRef = useRef(savedHost);

  const updatePlayers = (next: LanPlayer[]) => {
    setPlayers(next);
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

  const startSession = (nextPlayers: LanPlayer[]) => {
    const self = nextPlayers.find((player) => player.clientId === clientIdRef.current);
    if (self?.seat === 0) {
      const ordered = [...nextPlayers].sort(
        (left, right) => (left.seat ?? 0) - (right.seat ?? 0),
      );
      hostPlayersRef.current = ordered;
      const host = createHostSession({
        names: ordered.map((player) => player.name),
        sendToSeat: (seat, data) => {
          const target = ordered.find((player) => player.seat === seat);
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
      return;
    }
    setStatus('waiting');
  };

  const handleMessage = (msg: ServerMessage) => {
    switch (msg.type) {
      case 'created':
        clientIdRef.current = msg.clientId;
        codeRef.current = msg.code;
        hostTokenRef.current = msg.token;
        clearHostSnapshot();
        savedHostRef.current = null;
        pendingSnapshotRef.current = null;
        setIsHost(true);
        setCode(msg.code);
        setSavedHost(null);
        setStatus('room');
        break;
      case 'joined':
        clientIdRef.current = msg.clientId;
        hostIdRef.current = msg.hostId;
        codeRef.current = msg.code;
        clearHostSnapshot();
        savedHostRef.current = null;
        pendingSnapshotRef.current = null;
        setIsHost(false);
        setCode(msg.code);
        updatePlayers(msg.players);
        setHostOnline(true);
        setSavedHost(null);
        setStatus('room');
        break;
      case 'resumed': {
        clientIdRef.current = msg.clientId;
        hostIdRef.current = msg.hostId;
        codeRef.current = msg.code;
        hostTokenRef.current = msg.token;
        setIsHost(true);
        setCode(msg.code);
        updatePlayers(msg.players);
        setHostOnline(true);
        const snapshot = pendingSnapshotRef.current ?? savedHostRef.current;
        const ordered = [...msg.players].sort(
          (left, right) => (left.seat ?? 0) - (right.seat ?? 0),
        );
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
        const host = createHostSession({
          names: ordered.map((player) => player.name),
          initialState: snapshot.gameState,
          sendToSeat: (seat, data) => {
            const target = ordered.find((player) => player.seat === seat);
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
        updatePlayers(msg.players);
        if (hostRef.current) {
          applyPlayerConnections(msg.players);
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
          if (guestRef.current) {
            guestRef.current.applyView(data.publicState, data.privateState);
          } else {
            const guest = createGuestSession({
              initialView: {
                publicState: data.publicState,
                privateState: data.privateState,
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
          hostRef.current?.receiveAction(data.action);
        } else {
          setError(data.message);
        }
        break;
      }
      case 'error':
        if (pendingSnapshotRef.current) {
          pendingSnapshotRef.current = null;
          savedHostRef.current = null;
          clearHostSnapshot();
          setSavedHost(null);
          setStatus('lobby');
        }
        setError(msg.message);
        break;
      case 'host-left':
        setError('房主已离开，房间结束');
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
    const client = createLanClient({
      onOpen: () => {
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
        setStatus('lobby');
      },
      onClose: () => {
        setError('连接已断开，请确认局域网服务仍在运行');
        setStatus('error');
      },
      onMessage: handleMessage,
    });
    clientRef.current = client;
    return () => {
      hostUnsubRef.current?.();
      hostUnsubRef.current = null;
      client.close();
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
    clientRef.current?.send({ type: 'create', name: name.trim() });
  };

  const joinRoom = () => {
    const target = joinCode.trim();
    if (!canJoinRoom(name, target)) {
      setError(
        canCreateRoom(name) ? `请输入 ${ROOM_CODE_LENGTH} 位房间码` : '请先填写昵称',
      );
      return;
    }
    setError('');
    setMessage('');
    rememberName();
    clientRef.current?.send({ type: 'join', code: target, name: name.trim() });
  };

  const startGame = () => {
    clientRef.current?.send({ type: 'start' });
  };

  const leave = () => {
    clearHostSnapshot();
    hostUnsubRef.current?.();
    hostUnsubRef.current = null;
    savedHostRef.current = null;
    setSavedHost(null);
    clientRef.current?.send({ type: 'leave' });
    clientRef.current?.close();
    hostRef.current = null;
    guestRef.current = null;
    hostPlayersRef.current = [];
    hostTokenRef.current = '';
    setSession(null);
    setHostOnline(true);
    window.location.hash = '#/';
  };

  const copy = (text: string) => {
    window.prompt('复制以下内容', text);
  };

  if (status === 'game' && session) {
    return (
      <GameTable
        session={session}
        title={`局域网 · 房间 ${code}`}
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
        <div className="gt-room">{UI.lanTitle}</div>
        <div className="gt-tools">
          <ThemeSwitch />
        </div>
      </header>

      <main className="lan-paper">
        <div className="lan-head">
          <div className="lan-eyebrow">LAN PLAY</div>
          <h1>{UI.lanTitle}</h1>
          <p>同一 Wi-Fi 下，房主创建房间，朋友输入房间码加入。不需要外网。</p>
        </div>

        {status === 'connecting' && <p className="lan-note">正在连接局域网服务…</p>}

        {status === 'error' && (
          <div className="lan-error">
            <p className="lan-error-text">{error}</p>
            <p className="lan-note">
              请确认电脑上已运行 <code>npm run lan</code>，并且手机与电脑在同一 Wi-Fi。
            </p>
            <a className="paper-btn" href="#/">
              返回大厅
            </a>
          </div>
        )}

        {status === 'lobby' && (
          <div className="lan-form">
            <label className="lan-label" htmlFor="lan-name">
              昵称
            </label>
            <input
              id="lan-name"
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
            {savedHost && (
              <div className="lan-resume">
                <p className="lan-note">
                  检测到未结束的对局 <b>{savedHost.roomId}</b>（你是房主）
                </p>
                <button
                  type="button"
                  className="paper-btn"
                  disabled={!savedHost.hostToken}
                  onClick={() => {
                    pendingSnapshotRef.current = savedHost;
                    setStatus('connecting');
                    clientRef.current?.send({
                      type: 'resume-host',
                      code: savedHost.roomId,
                      token: savedHost.hostToken ?? '',
                      name: savedHost.hostName,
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
                    savedHostRef.current = null;
                    setSavedHost(null);
                  }}
                >
                  放弃恢复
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
            <p className="lan-note">朋友在同一 Wi-Fi 下打开：{address}</p>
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
                onClick={() => copy(`${address}/?code=${code}#/lan`)}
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
                      {player.clientId === players[0]?.clientId ? '房主' : ''}
                      {player.clientId === clientIdRef.current ? ' · 你' : ''}
                      {player.connected === false ? ' · 离线' : ''}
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
            <p className="lan-note">如果长时间没有进入，请让房主重新开始。</p>
          </div>
        )}
      </main>
    </div>
  );
}