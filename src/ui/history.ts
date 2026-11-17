export interface HistoryEntry {
  id: string;
  time: number;
  players: { name: string; score: number }[];
  winnerName: string;
}

const KEY = 'ssap-history';
const MAX_ENTRIES = 20;

export function addHistoryEntry(
  list: readonly HistoryEntry[],
  entry: HistoryEntry,
): HistoryEntry[] {
  return [entry, ...list].slice(0, MAX_ENTRIES);
}

export function readHistory(): HistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return (parsed as HistoryEntry[]).slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

export function writeHistory(list: readonly HistoryEntry[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // 隐私模式等场景忽略持久化失败
  }
}
