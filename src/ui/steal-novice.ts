const STORAGE_KEY = 'ssap-steal-intro-v1';

export type StealIntroRole = 'thief' | 'victim';

type SeenState = Partial<Record<StealIntroRole, boolean>>;

function read(): SeenState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SeenState) : {};
  } catch {
    return {};
  }
}

export function hasSeenStealIntro(role: StealIntroRole): boolean {
  return read()[role] === true;
}

export function markStealIntroSeen(role: StealIntroRole): void {
  try {
    const next = { ...read(), [role]: true };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 隐私模式下无法持久化，不影响本次对局。
  }
}
