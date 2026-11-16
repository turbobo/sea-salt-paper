import { useEffect, useRef, useState } from 'react';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { GameTable } from './GameTable';
import {
  createOnlineClient,
  isOnlineConfigured,
  type OnlineClient,
} from '../../net/online-client';
import {
  makeRoomCode,
  nextSeat,
  type OnlineEnvelope,
  type OnlinePlayer,
  type OnlineRelay,
} from '../../net/online-protocol';
import {
  createGuestSession,
  createHostSession,
  type GuestSession,
  type HostSession,
} from '../../net/session-adapters';
import type { GameSession } from '../../net/game-session';
import {
  clearPlayerName,
  normalizePlayerName,
  readPlayerName,
  savePlayerName,
} from '../player-name';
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

  const clientRef = useRef<OnlineClient | null>(null);
  const hostRef = useRef<HostSession | null>(null);
  const guestRef = useRef<GuestSession | null>(null);
  const playersRef = useRef<OnlinePlayer[]>([]);
  const isHostRef = useRef(false);
  const startedRef = useRef(false);
  const welcomeRef = useRef(false);
  const hostIdRef = useRef('');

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
            client.send(
              'welcome',
              {
                seat: existing.seat,
                players: playersRef.current,
                started: true,
                hostId: client.clientId,
              },
              msg.from,
            );
            const seatView = hostRef.current?.getSeatView(existing.seat);
            if (seatView) {
              client.send(
                'view',
                {
                  kind: 'view',
                  publicState: seatView.publicState,
                  privateState: seatView.privateState,
                },
                msg.from,
              );
            }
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
        client.send(
          'welcome',
          { seat, players: next, started: false, hostId: client.clientId },
          msg.from,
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
        hostIdRef.current = payload.hostId;
        playersRef.current = payload.players;
        setPlayers(payload.players);
        setSavedRoom(null);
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
        setStatus(payload.started ? 'waiting' : 'room');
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
        if (!hostIdRef.current) {
          hostIdRef.current = msg.from;
        }
        const payload = msg.payload as OnlineRelay;
        if (payload.kind !== 'view') {
          return;
        }
        if (guestRef.current) {
          guestRef.current.applyView(payload.publicState, payload.privateState);
        } else {
          const guest = createGuestSession({
            initialView: {
              publicState: payload.publicState,
              privateState: payload.privateState,
            },
            sendAction: (action) => {
              const hostId = hostIdRef.current;
              if (hostId) {
                client.send('action', { kind: 'action', action }, hostId);
              }
            },
          });
          guestRef.current = guest;
          setSession(guest);
          setStatus('game');
        }
        return;
      }
      case 'action': {
        const payload = msg.payload as OnlineRelay;
        if (payload.kind === 'action') {
          hostRef.current?.receiveAction(payload.action);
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
        const next = playersRef.current.filter(
          (player) => player.clientId !== msg.from,
        );
        playersRef.current = next;
        setPlayers(next);
        client.send('room', { players: next, started: startedRef.current });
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
    options?: { clientId?: string; reconnect?: boolean; name?: string },
  ) => {
    setStatus('connecting');
    setError('');
    setMessage('');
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
        const hostPlayer: OnlinePlayer = {
          clientId: client.clientId,
          name: nextName || '房主',
          seat: 0,
        };
        playersRef.current = [hostPlayer];
        setPlayers([hostPlayer]);
        setStatus('room');
      } else {
        welcomeRef.current = false;
        client.send('hello', {
          name: nextName || '玩家',
          reconnect: Boolean(options?.reconnect),
        });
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
    void connectRoom(makeRoomCode(), true);
  };

  const joinRoom = () => {
    const target = joinCode.trim();
    if (target.length !== 6) {
      setError('请输入 6 位房间码');
      return;
    }
    void connectRoom(target, false);
  };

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
      createRoom();
    } else if (joinCode.length === 6) {
      void connectRoom(joinCode, false);
    }
  }, [status, joinCode]);

  const startGame = () => {
    const client = clientRef.current;
    if (!client || playersRef.current.length < 2) {
      return;
    }
    startedRef.current = true;
    const ordered = [...playersRef.current].sort(
      (left, right) => left.seat - right.seat,
    );
    client.send('start', { players: ordered });
    const host = createHostSession({
      names: ordered.map((player) => player.name),
      sendToSeat: (seat, data) => {
        const target = ordered.find((player) => player.seat === seat);
        if (target) {
          client.send('view', data, target.clientId);
        }
      },
    });
    hostRef.current = host;
    setSession(host);
    setStatus('game');
  };

  const leave = () => {
    try {
      sessionStorage.removeItem('ssap.online');
    } catch (error) {
      // 忽略清理失败
    }
    setSavedRoom(null);
    clientRef.current?.leave();
    clientRef.current = null;
    hostRef.current = null;
    guestRef.current = null;
    setSession(null);
    setStatus('lobby');
    setPlayers([]);
    playersRef.current = [];
    isHostRef.current = false;
    startedRef.current = false;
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
      clientRef.current?.leave();
    };
  }, []);

  const copy = (text: string) => {
    window.prompt('复制以下内容', text);
  };

  if (status === 'game' && session) {
    return (
      <GameTable session={session} title={`公网 · 房间 ${code}`} onExit={leave} />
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
        <ThemeSwitch />
      </header>

      <main className="lan-paper">
        <div className="lan-head">
          <div className="lan-eyebrow">ONLINE PLAY</div>
          <h1>{UI.onlineTitle}</h1>
          <p>房间码邀请，远程朋友也能一起玩。房主是权威，其他人只发送操作。</p>
        </div>

        {status === 'unconfigured' && (
          <div className="lan-error">
            <p className="lan-error-text">未配置 GoEasy AppKey，公网联机不可用。</p>
            <p className="lan-note">
              在项目根目录的 <code>.env.local</code> 中设置{' '}
              <code>VITE_GOEASY_APPKEY</code>，然后重新构建。
            </p>
            <a className="paper-btn" href="#/">
              返回大厅
            </a>
          </div>
        )}

        {status === 'connecting' && <p className="lan-note">正在连接公网服务…</p>}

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
            {savedRoom && (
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
            <button type="button" className="paper-btn" onClick={createRoom}>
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
              <button type="button" className="paper-btn paper-btn--ghost" onClick={joinRoom}>
                加入
              </button>
            </div>
            {error && <p className="lan-error-text">{error}</p>}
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