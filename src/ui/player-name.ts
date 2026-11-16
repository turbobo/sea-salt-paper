const STORAGE_KEY = 'ssap.playerName.v1';
export const NAME_MAX_LENGTH = 12;

export function normalizePlayerName(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX_LENGTH);
}

export function readPlayerName(): string {
  try {
    return normalizePlayerName(localStorage.getItem(STORAGE_KEY) ?? '');
  } catch (error) {
    return '';
  }
}

export function savePlayerName(value: string): string {
  const name = normalizePlayerName(value);
  try {
    if (name) {
      localStorage.setItem(STORAGE_KEY, name);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch (error) {
    return name;
  }
  return name;
}

export function clearPlayerName(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    // 隐私模式下不可写时忽略
  }
}