import { isRoomAccess, type RoomAccess } from '../net/room-access';

const STORAGE_KEY = 'ssap.roomAccess';

export function readRoomAccessPreference(): RoomAccess {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isRoomAccess(value) ? value : 'public';
  } catch (error) {
    return 'public';
  }
}

export function saveRoomAccessPreference(access: RoomAccess): void {
  try {
    localStorage.setItem(STORAGE_KEY, access);
  } catch (error) {
    // 存储不可用时只影响下次默认选项
  }
}