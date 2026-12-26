/* RELEASE is generated from the public build artifacts by build-offline.js. */
const scope = self.registration.scope;
const cachePrefix = 'pecule-static:' + scope + ':';
const cacheName = cachePrefix + RELEASE.version;
const indexUrl = new URL('index.html', scope).href;
const publicUrls = new Set(RELEASE.assets.map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      // Install atomically: a failed resource must not activate a partial release.
      await cache.addAll([...publicUrls].map(url => new Request(url, {
        cache: 'reload', credentials: 'omit', redirect: 'error',
      })));
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

// Never skip the waiting phase on install: open tabs keep their coherent release until the user asks to reload.
self.addEventListener('message', event => {
  if (event.data === 'activate-release') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

function resolvePublicUrl(request) {
  if (request.method !== 'GET' || request.cache === 'no-store' || request.headers.has('Authorization')) return null;
  const url = new URL(request.url);
  if (RELEASE.angular && request.mode === 'navigate' && url.href.startsWith(scope)) {
    const route = (url.origin + url.pathname).slice(scope.length);
    if (/^(dashboard|accounts|projects|settings|transactions|budget(\/\d{4}-\d{2})?|analytics(\/\d{4})?)\/?$/.test(route)) return indexUrl;
  }
  // OAuth returns may include a query parameter; always serve the same public shell.
  if (request.mode === 'navigate' && (url.origin + url.pathname === scope || url.origin + url.pathname === indexUrl)) {
    return indexUrl;
  }
  return publicUrls.has(url.href) ? url.href : null;
}

self.addEventListener('fetch', event => {
  const url = resolvePublicUrl(event.request);
  // Never intercept or cache Identity API calls, remote photos, or other unknown URLs.
  if (!url) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(url) || fetch(event.request);
  })());
});
