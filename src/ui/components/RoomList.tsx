import { useState } from 'react';
import { ModalSurface } from './ModalSurface';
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
  const close = () => setOpen(false);
  const requestJoin = (room: RoomSummary) => {
    setOpen(false);
    onJoin(room);
  };
  const joinableCount = rooms.filter((room) => room.joinable).length;
  const heading = mode === 'lan' ? '附近房间' : '在线房间';

  return (
    <>
      <button
        type="button"
        className="screen-room-list"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span>{heading}</span>
        <span>{loading ? '正在查找…' : error ? '查看状态' : `${joinableCount} 间可加入`} <span aria-hidden="true">›</span></span>
      </button>

      {open && (
        <ModalSurface
          className="table-sheet room-sheet"
          panelClassName="table-sheet__panel room-sheet__panel"
          label={heading}
          onClose={close}
          initialFocus=".sheet-close"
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
            <RoomListBody
              rooms={rooms}
              loading={loading}
              error={error}
              emptyText={emptyText}
              onJoin={requestJoin}
            />
        </ModalSurface>
      )}
    </>
  );
}
