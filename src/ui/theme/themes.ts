export const SKIN_IDS = ['paper', 'deep'] as const;
export type SkinId = (typeof SKIN_IDS)[number];

export const THEME_MODES = ['system', 'paper', 'deep'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export interface SkinMeta {
  id: SkinId;
  label: string;
  description: string;
}

export const SKINS: Record<SkinId, SkinMeta> = {
  paper: {
    id: 'paper',
    label: '纸感',
    description: '米白纸底 · 手作折纸感',
  },
  deep: {
    id: 'deep',
    label: '深海',
    description: '深蓝底 · 夜间发光',
  },
};

export function isSkinId(value: unknown): value is SkinId {
  return value === 'paper' || value === 'deep';
}

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'system' || value === 'paper' || value === 'deep';
}

export function resolveSkin(mode: ThemeMode, prefersDark: boolean): SkinId {
  if (mode === 'system') {
    return prefersDark ? 'deep' : 'paper';
  }
  return mode;
}
