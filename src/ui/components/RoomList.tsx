import { useCallback, useRef, useState } from 'react';
import { useModalFocus } from '../hooks/useModalFocus';
import type { RoomSummary } from '../../net/room-summary';

function RoomListBody({
  rooms,
  loading,
  error,
  emptyText,
  onJoin,
}: {
  rooms: RoomSummary[];
  loading: boolean;
  error: string;
  emptyText: string;
  onJoin: (room: RoomSummary) => void;
}) {
  if (loading && rooms.length === 0) {
    return <p className="room-list__empty">正在获取房间…</p>;
  }
  if (error && rooms.length === 0) {
    return <p className="room-list__empty">{error}</p>;
  }
  if (rooms.length === 0) {
    return <p className="room-list__empty">{emptyText}</p>;
  }
  return (
    <>
      {error && <p className="room-list__error">{error}</p>}
      <ul className="room-list__rows">
        {rooms.map((room) => {
          const state = room.started
            ? '进行中'
            : room.players >= room.capacity
              ? '已满'
              : '等待中';
          return (
            <li key={room.roomId}>
              <button
                type="button"
                className="room-row"
                disabled={!room.joinable}
                onClick={() => onJoin(room)}
                aria-label={`${room.hostName} 的房间 ${room.roomId}，${room.players}/${room.capacity}，${state}${room.access === 'password' ? '，需要密码' : ''}${room.joinable ? '，点击加入' : ''}`}
              >
                <span className="room-row__host">
                  <b>{room.hostName}</b>
                  <small className={room.joinable ? 'is-open' : 'is-closed'}>{state}</small>
                  {room.access === 'password' && (
                    <small className="room-row__lock">密码</small>
                  )}
                </span>
                <span className="room-row__meta">
                  {room.players}/{room.capacity}
                </span>
                <span className="room-row__code">{room.roomId}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function RoomListSection({
  rooms,
  loading,
  error,
  onJoin,
  emptyText = '暂无房间，创建一个或用房间码加入',
  mode,
}: {
  rooms: RoomSummary[];
  loading: boolean;
  error: string;
  onJoin: (room: RoomSummary) => void;
  emptyText?: string;
  mode: 'lan' | 'online';
}) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const requestJoin = (room: RoomSummary) => {
    setOpen(false);
    onJoin(room);
  };
  useModalFocus(panelRef, open ? close : undefined, '.sheet-close');

  const joinableCount = rooms.filter((room) => room.joinable).length;
  const heading = mode === 'lan' ? '附近房间' : '在线房间';
  const label = mode === 'lan' ? '同一 Wi-Fi 上的房间' : '在线服务上的房间 · 公开与密码房';

  return (
    <>
      <div className="room-list-inline">
        <div className="room-list__head">
          <b>{heading}</b>
          <span>
            {joinableCount} 可加入 · 共 {rooms.length}
          </span>
        </div>
        <RoomListBody
          rooms={rooms}
          loading={loading}
          error={error}
          emptyText={emptyText}
          onJoin={requestJoin}
        />
      </div>

      <button
        type="button"
        className="room-list-trigger"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <span>{heading}</span>
        <b>{joinableCount}</b>
        <span aria-hidden="true">›</span>
      </button>

      {open && (
        <div
          className="table-sheet room-sheet"
          role="dialog"
          aria-modal="true"
          aria-label={heading}
          onPointerDown={close}
        >
          <div
            ref={panelRef}
            className="table-sheet__panel room-sheet__panel"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="sheet-close"
              aria-label={`关闭${heading}`}
              onClick={close}
            >
              ✕
            </button>
            <h2 className="room-sheet__title">{heading}</h2>
            <p className="room-sheet__hint">{label} · 自动更新</p>
            <RoomListBody
              rooms={rooms}
              loading={loading}
              error={error}
              emptyText={emptyText}
              onJoin={requestJoin}
            />
          </div>
        </div>
      )}
    </>
  );
}
