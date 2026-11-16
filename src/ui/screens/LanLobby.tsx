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
  clearPlayerName,
  readPlayerName,
  savePlayerName,
} from '../player-name';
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

  const clientRef = useRef<LanClient | null>(null);
  const clientIdRef = useRef('');
  const hostIdRef = useRef('');
  const hostRef = useRef<HostSession | null>(null);
  const guestRef = useRef<GuestSession | null>(null);

  const updatePlayers = (next: LanPlayer[]) => {
    setPlayers(next);
  };

  const startSession = (nextPlayers: LanPlayer[]) => {
    const self = nextPlayers.find((player) => player.clientId === clientIdRef.current);
    if (self?.seat === 0) {
      const ordered = [...nextPlayers].sort(
        (left, right) => (left.seat ?? 0) - (right.seat ?? 0),
      );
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
      return;
    }
    setStatus('waiting');
  };

  const handleMessage = (msg: ServerMessage) => {
    switch (msg.type) {
      case 'created':
        clientIdRef.current = msg.clientId;
        setIsHost(true);
        setCode(msg.code);
        setStatus('room');
        break;
      case 'joined':
        clientIdRef.current = msg.clientId;
        hostIdRef.current = msg.hostId;
        setIsHost(false);
        setCode(msg.code);
        updatePlayers(msg.players);
        setStatus('room');
        break;
      case 'room-info':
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
      onOpen: () => setStatus('lobby'),
      onClose: () => {
        setError('连接已断开，请确认局域网服务仍在运行');
        setStatus('error');
      },
      onMessage: handleMessage,
    });
    clientRef.current = client;
    return () => client.close();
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
    rememberName();
    clientRef.current?.send({ type: 'create', name: name.trim() || '房主' });
  };

  const joinRoom = () => {
    const target = joinCode.trim();
    if (target.length !== 6) {
      setError('请输入 6 位房间码');
      return;
    }
    setError('');
    setMessage('');
    rememberName();
    clientRef.current?.send({ type: 'join', code: target, name: name.trim() || '玩家' });
  };

  const startGame = () => {
    clientRef.current?.send({ type: 'start' });
  };

  const leave = () => {
    clientRef.current?.send({ type: 'leave' });
    clientRef.current?.close();
    hostRef.current = null;
    guestRef.current = null;
    setSession(null);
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
        <ThemeSwitch />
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