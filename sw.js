// Revalidate the game on each visit. A running game is never interrupted.
const home = self.registration.scope;
const prefix = 'window-rush-' + new URL(home).pathname + '-';
const slot = prefix + '0f15c3ecd8af';
const assets = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png']
  .map(path => new URL(path, home).href);
const index = new URL('index.html', home).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(slot);
    await cache.addAll([home, ...assets].map(url => new Request(url, {cache: 'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Keep sibling games and unrelated caches intact on shared hosts.
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== slot)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function visit(request, event) {
  let response;
  try {
    response = await fetch(request, {cache: 'no-cache'});
  } catch (error) {
    const saved = await caches.open(slot).then(cache => cache.match(home));
    if (saved) return saved;
    throw error;
  }
  // Transient hosting failures should leave the last playable build intact.
  if (response.status >= 500) {
    const saved = await caches.open(slot).then(cache => cache.match(home)).catch(() => null);
    return saved || response;
  }
  if (response.status === 200 && !response.redirected &&
      response.headers.get('content-type')?.includes('text/html')) {
    const copy = response.clone();
    // Storage pressure should never prevent a successful online launch.
    event.waitUntil(caches.open(slot).then(cache => cache.put(home, copy)).catch(() => {}));
  }
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  if (url.href === home || url.href === index) {
    event.respondWith(visit(request, event));
  } else if (assets.includes(url.href)) {
    event.respondWith(caches.open(slot).then(cache => cache.match(url.href))
      .catch(() => null).then(hit => hit || fetch(request)));
  }
});
