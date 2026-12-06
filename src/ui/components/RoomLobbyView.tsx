import type { ReactNode } from 'react';
import type { StealMode } from '../../core/cards';
import { ROOM_CODE_LENGTH } from '../lobby-validation';
import { NAME_MAX_LENGTH } from '../player-name';
import { UI } from '../i18n/strings.zh';
import { CopyButton } from './CopyButton';

export type RoomEntryMode = 'create' | 'join';

export function RoomEntryForm({ mode, onModeChange, name, onNameChange, onNameBlur, onForgetName, code, onCodeChange,
  canCreate, canJoin, onCreate, onJoin, createOptions, joinOptions, rooms, recovery, error }: {
  mode: RoomEntryMode;
  onModeChange: (mode: RoomEntryMode) => void;
  name: string;
  onNameChange: (name: string) => void;
  onNameBlur: () => void;
  onForgetName?: () => void;
  code: string;
  onCodeChange: (code: string) => void;
  canCreate: boolean;
  canJoin: boolean;
  onCreate: () => void;
  onJoin: () => void;
  createOptions?: ReactNode;
  joinOptions?: ReactNode;
  rooms: ReactNode;
  recovery?: ReactNode;
  error?: string;
}) {
  const joining = mode === 'join';

  return (
    <>
      {recovery}
      <div className="screen-card screen-stack">
        <div className="screen-choices" role="group" aria-label="进入房间的方式">
          <button type="button" aria-pressed={!joining} onClick={() => onModeChange('create')}>创建房间</button>
          <button type="button" aria-pressed={joining} onClick={() => onModeChange('join')}>加入房间</button>
        </div>
        <form className="screen-stack" onSubmit={(event) => {
          event.preventDefault();
          if (joining && canJoin) onJoin();
          if (!joining && canCreate) onCreate();
        }}>
          <div className="screen-field">
            <div className="screen-field__head">
              <label htmlFor="room-nickname">{UI.nickname}</label>
              {onForgetName && <button className="screen-text-button" type="button" onClick={onForgetName}>清除记住的昵称</button>}
            </div>
            <input id="room-nickname" className="field" autoComplete="nickname" value={name}
              maxLength={NAME_MAX_LENGTH} placeholder={UI.nicknamePlaceholder}
              onChange={(event) => onNameChange(event.target.value)} onBlur={onNameBlur} />
          </div>
          {joining ? (
            <>
              <label className="screen-field">房间码
                <input className="field" inputMode="numeric" autoComplete="off" maxLength={ROOM_CODE_LENGTH}
                  value={code} placeholder="6 位数字" onChange={(event) => onCodeChange(event.target.value.replace(/\D/g, ''))} />
              </label>
              {joinOptions}
            </>
          ) : createOptions}
          {error && <p className="screen-error" role="alert">{error}</p>}
          <button className="paper-btn" type="submit" disabled={joining ? !canJoin : !canCreate}>
            {joining ? '加入房间' : '创建房间'}
          </button>
        </form>
        {rooms}
      </div>
    </>
  );
}

export function RoomRecovery({ title, onResume, onForget, disabled }: {
  title: string;
  onResume: () => void;
  onForget?: () => void;
  disabled?: boolean;
}) {
  return (
    <section className="screen-card screen-recovery" aria-label="恢复房间">
      <b>{title}</b>
      <div className="screen-actions">
        <button type="button" className="paper-btn" disabled={disabled} onClick={onResume}>恢复房间</button>
        {onForget && <button type="button" className="paper-btn paper-btn--ghost" onClick={onForget}>放弃恢复</button>}
      </div>
    </section>
  );
}

type RoomMember = { clientId: string; name: string; seat: number | null; connected?: boolean };

export function WaitingRoom({ code, inviteUrl, players, selfId, hostId, isHost, extraMode, onExtraMode,
  stealMode, onStealMode, onStart, access, inviteOptions, message, error }: {
  code: string;
  inviteUrl: string;
  players: readonly RoomMember[];
  selfId?: string;
  hostId?: string;
  isHost: boolean;
  extraMode: boolean;
  onExtraMode: (enabled: boolean) => void;
  stealMode: StealMode;
  onStealMode: (mode: StealMode) => void;
  onStart: () => void;
  access?: ReactNode;
  inviteOptions?: ReactNode;
  message?: string;
  error?: string;
}) {
  return (
    <div className="screen-stack">
      <section className="screen-card screen-stack" aria-label="邀请加入">
        <div className="screen-room-code"><div><span>房间码</span><strong>{code}</strong></div>{access}</div>
        <div className="screen-actions">
          <CopyButton text={inviteUrl} className="paper-btn" successMessage="邀请链接已复制">复制邀请链接</CopyButton>
          <CopyButton text={code} successMessage="房间码已复制">复制房间码</CopyButton>
        </div>
        {inviteOptions}
      </section>
      <section className="screen-card screen-stack">
        <h2 className="screen-section-title">房间成员 <span>{players.length}/4</span></h2>
        <ul className="screen-members">
          {players.map((player) => {
            const host = hostId ? player.clientId === hostId : player.seat === 0;
            const roles = [host && '房主', player.clientId === selfId && '你', player.connected === false && '离线'];
            return <li key={player.clientId}><b>{player.name}</b><small>{roles.filter(Boolean).join(' · ')}</small></li>;
          })}
        </ul>
        {isHost && (
          <details className="screen-disclosure">
            <summary>本局设置</summary>
            <label className="screen-toggle"><input type="checkbox" checked={extraMode} onChange={(event) => onExtraMode(event.target.checked)} /> Extra 扩展</label>
            <label className="screen-field">偷牌仪式
              <select className="field" value={stealMode} onChange={(event) => onStealMode(event.target.value as StealMode)}>
                <option value="random">关闭 · 快速随机</option>
                <option value="veil">牌背 · 隐藏牌面</option>
                <option value="open">明牌 · 向偷牌者公开</option>
              </select>
            </label>
          </details>
        )}
        {error && <p className="screen-error" role="alert">{error}</p>}
        {message && <p className="screen-note" role="status">{message}</p>}
        {isHost
          ? <button type="button" className="paper-btn" disabled={players.length < 2} onClick={onStart}>{players.length < 2 ? '至少 2 人才能开始' : '开始对局'}</button>
          : <p className="screen-note" role="status">等待房主开始对局</p>}
      </section>
    </div>
  );
}
