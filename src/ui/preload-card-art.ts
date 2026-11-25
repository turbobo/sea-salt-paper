import { useEffect } from 'react';

let started = false;

interface CardArtManifest {
  types: Record<string, { mini: string; sm: string; lg: string }>;
}

function shouldSkip(): boolean {
  const connection = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  if (connection?.saveData) {
    return true;
  }
  const effectiveType = connection?.effectiveType ?? '';
  return effectiveType === 'slow-2g' || effectiveType === '2g';
}

export function preloadCardArt(): void {
  if (started || typeof window === 'undefined' || shouldSkip()) {
    return;
  }
  started = true;
  const run = () => {
    const manifestUrl = `${import.meta.env.BASE_URL}cards/v2/manifest.json`;
    fetch(manifestUrl, { cache: 'no-cache' })
      .then((response) => (response.ok ? response.json() : null))
      .then((manifest: CardArtManifest | null) => {
        if (!manifest?.types) {
          return;
        }
        const urls = new Set<string>();
        for (const tiers of Object.values(manifest.types)) {
          urls.add(tiers.sm);
          urls.add(tiers.mini);
        }
        for (const relative of urls) {
          const image = new Image();
          image.decoding = 'async';
          image.src = `${import.meta.env.BASE_URL}${relative}`;
        }
      })
      .catch(() => undefined);
  };
  const idle = (
    window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
    }
  ).requestIdleCallback;
  if (idle) {
    idle.call(window, run, { timeout: 3000 });
  } else {
    window.setTimeout(run, 800);
  }
}

export function usePreloadCardArt(): void {
  useEffect(() => {
    preloadCardArt();
  }, []);
}
