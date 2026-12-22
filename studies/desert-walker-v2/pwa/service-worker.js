/* global RELEASE, PATHS */
const scope = self.registration.scope;
const index = new URL('index.html', scope).href;
const assets = new URL('assets/', scope).href;
const cachePrefix = 'the-long-crossing:' + scope + ':';
const cacheName = cachePrefix + RELEASE;
const precache = new Set(PATHS.map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      const options = { cache: 'reload', redirect: 'error' };
      const shell = await fetch(index, options);
      // A deploy can finish between requesting the worker and the game shell.
      // Keep the previous release if those files came from different builds.
      const expected = '<meta name="walker-release" content="' + RELEASE + '">';
      if (shell.status !== 200 || !(await shell.clone().text()).includes(expected)) {
        throw new Error('The game shell and service worker are from different releases.');
      }
      const resources = [...precache].filter(url => url !== index);
      await cache.addAll(resources.map(url => new Request(url, options)));
      await cache.put(index, shell);
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

async function previousCaches() {
  return (await caches.keys()).filter(name => name.startsWith(cachePrefix) && name !== cacheName);
}

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // An update can be accepted in one tab while another tab is still on the
    // previous build. Its hashed assets can still be read from the old cache.
    const gameWindows = windows.filter(client => client.url.startsWith(scope));
    if (gameWindows.length <= 1) {
      const old = await previousCaches();
      // Keep the immediate predecessor while the updating title page reloads.
      // With no open page, a natural activation can retire every old release.
      if (gameWindows.length === 1) old.pop();
      await Promise.all(old.map(name => caches.delete(name)));
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.source?.type !== 'window' || !event.source.url.startsWith(scope)) return;
  if (event.data?.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }
  if (event.data?.type === 'CHECK_OFFLINE' && event.ports[0]) {
    event.waitUntil((async () => {
      try {
        const cache = await caches.open(cacheName);
        const stored = new Set((await cache.keys()).map(request => request.url));
        event.ports[0].postMessage({ ready: [...precache].every(url => stored.has(url)) });
      } catch {
        event.ports[0].postMessage({ ready: false });
      }
    })());
  }
});

function isGameNavigation(request, url) {
  return request.mode === 'navigate' && (url.origin + url.pathname === scope || url.origin + url.pathname === index);
}

async function fromCache(url, request) {
  let response = await caches.match(url, { cacheName });
  if (!response && url.startsWith(assets)) {
    for (const name of await previousCaches()) {
      response = await caches.match(url, { cacheName: name });
      if (response) break;
    }
  }
  const range = request.headers.get('range');
  if (response && range) return byteRange(response, range);
  return response ?? fetch(request);
}

async function byteRange(response, range) {
  const bytes = await response.arrayBuffer();
  const length = bytes.byteLength;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
  const start = match?.[1] ? Number(match[1]) : Math.max(0, length - Number(match?.[2]));
  const end = match?.[1] && match[2] ? Math.min(length - 1, Number(match[2])) : length - 1;
  if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) || start >= length || end < start) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + length } });
  }
  const headers = new Headers(response.headers);
  headers.delete('Content-Encoding');
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + length);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(bytes.slice(start, end + 1), { status: 206, headers });
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const url = new URL(request.url);
  if (isGameNavigation(request, url)) {
    event.respondWith(fromCache(index, request));
  } else if (precache.has(request.url) || (!url.search && request.url.startsWith(assets))) {
    event.respondWith(fromCache(request.url, request));
  }
});
