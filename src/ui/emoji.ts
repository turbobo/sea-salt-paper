export const EMOJIS = ['😀', '😂', '😮', '😭', '😡', '👍', '👏', '❓'] as const;

const MUTE_KEY = 'ssap-emoji-muted';

export function readEmojiMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeEmojiMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // 隐私模式等场景忽略持久化失败
  }
}
