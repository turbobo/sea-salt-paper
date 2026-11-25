const CACHE = 'ssap-v3';
const CARD_CACHE = 'ssap-cards-v1';
const PRECACHE_TIMEOUT_MS = 4000;

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PRECACHE_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function withoutContentEncoding(response) {
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  headers.delete('vary');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function precacheCards() {
  const manifestUrl = new URL('cards/v2/manifest.json', self.registration.scope).toString();
  let manifest;
  try {
    const response = await fetchWithTimeout(manifestUrl, { cache: 'no-cache' });
    if (!response.ok) {
      return;
    }
    const cardCache = await caches.open(CARD_CACHE);
    await cardCache.put(manifestUrl, withoutContentEncoding(response.clone()));
    manifest = await response.json();
  } catch (error) {
    return;
  }
  const urls = Array.isArray(manifest?.precache) ? manifest.precache : [];
  const cache = await caches.open(CARD_CACHE);
  await Promise.allSettled(
    urls.map(async (relative) => {
      const url = new URL(relative, self.registration.scope).toString();
      try {
        const response = await fetchWithTimeout(url, { cache: 'reload' });
        if (response.ok) {
          await cache.put(url, withoutContentEncoding(response.clone()));
        }
      } catch (error) {
        // 弱网下预缓存失败不阻断 Service Worker 安装，运行时再补。
      }
    }),
  );
}

async function precacheShellAssets() {
  const cache = await caches.open(CACHE);
  let html;
  try {
    const response = await fetchWithTimeout('/index.html', { cache: 'reload' });
    if (!response.ok) {
      return;
    }
    html = await response.text();
    await cache.put('/index.html', new Response(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    }));
  } catch (error) {
    return;
  }
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)]
    .map((match) => match[1])
    .filter((value, index, list) => list.indexOf(value) === index);
  await Promise.allSettled(
    assets.map(async (relative) => {
      const url = new URL(relative, self.location.origin).toString();
      try {
        const response = await fetchWithTimeout(url);
        if (response.ok) {
          await cache.put(url, withoutContentEncoding(response.clone()));
        }
      } catch (error) {
        // 首次安装弱网失败时，后续在线访问会由 runtime cache 补上。
      }
    }),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .open(CACHE)
        .then((cache) => cache.addAll(['/', '/index.html', '/manifest.webmanifest'])),
      precacheShellAssets(),
      precacheCards(),
    ]).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE && !key.startsWith('ssap-cards-'))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put('/index.html', copy));
          return response;
        })
        .catch(() => caches.match('/index.html', { ignoreVary: true }).then((hit) => (hit ? withoutContentEncoding(hit) : Response.error()))),
    );
    return;
  }

  if (url.pathname.startsWith('/cards/')) {
    event.respondWith(
      caches.open(CARD_CACHE).then(async (cache) => {
        const hit = await cache.match(request, { ignoreVary: true });
        if (hit) {
          return withoutContentEncoding(hit);
        }
        try {
          const response = await fetch(request);
          if (response.ok) {
            await cache.put(request, withoutContentEncoding(response.clone()));
          }
          return response;
        } catch (error) {
          return new Response('', { status: 504, statusText: 'Card art unavailable' });
        }
      }),
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((hit) => {
      if (hit) {
        return withoutContentEncoding(hit);
      }
      return fetch(request).then((response) => {
        if (response.ok && (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/'))) {
          const copy = withoutContentEncoding(response.clone());
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});
