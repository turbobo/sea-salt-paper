import { useSyncExternalStore } from 'react';
import { isThemeMode, resolveSkin, type SkinId, type ThemeMode } from './themes';

const STORAGE_KEY = 'ssap.themeMode';
const listeners = new Set<() => void>();

function readStoredMode(): ThemeMode {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isThemeMode(value) ? value : 'system';
  } catch (error) {
    return 'system';
  }
}

function readForcedSkin(): SkinId | null {
  try {
    const value = new URLSearchParams(location.search).get('skin');
    return value === 'paper' || value === 'deep' ? value : null;
  } catch (error) {
    return null;
  }
}

function prefersDark(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch (error) {
    return false;
  }
}

const forcedSkin = typeof window === 'undefined' ? null : readForcedSkin();
let mode: ThemeMode = forcedSkin ?? (typeof window === 'undefined' ? 'system' : readStoredMode());
let skin: SkinId = resolveSkin(mode, typeof window === 'undefined' ? false : prefersDark());

function applyDom(): void {
  if (typeof document === 'undefined') {
    return;
  }
  document.documentElement.dataset.skin = skin;
  document.documentElement.dataset.themeMode = mode;
  document.documentElement.style.colorScheme = skin === 'deep' ? 'dark' : 'light';
}

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getThemeMode(): ThemeMode {
  return mode;
}

export function getResolvedSkin(): SkinId {
  return skin;
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setThemeMode(next: ThemeMode): void {
  mode = next;
  skin = resolveSkin(next, prefersDark());
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch (error) {
    /* 存储不可用时仅本次生效 */
  }
  applyDom();
  emit();
}

export function reapplyTheme(): void {
  skin = resolveSkin(mode, prefersDark());
  applyDom();
  emit();
}

export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(subscribeTheme, getThemeMode, () => 'system' as ThemeMode);
}

export function useResolvedSkin(): SkinId {
  return useSyncExternalStore(subscribeTheme, getResolvedSkin, () => 'paper' as SkinId);
}

applyDom();

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = (): void => {
    if (mode === 'system') {
      reapplyTheme();
    }
  };
  if (typeof media.addEventListener === 'function') {
    media.addEventListener('change', onChange);
  } else if (typeof media.addListener === 'function') {
    media.addListener(onChange);
  }
}
