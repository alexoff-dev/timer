// Newest version when online, saved copy when offline.
const CACHE = 'timer-v3';
const FILES = ['./', 'style.css', 'app.js', 'ui.js', 'sound.js', 'sequence.js', 'runner.js', 'intervals.js', 'plans.js', 'sessions.js', 'clocks.js', 'chess.js', 'transfer.js', 'merge.js', 'cooking.js', 'kitchen.js', 'manifest.webmanifest', 'fonts/anybody.woff2', 'icons/icon-192.png', 'icons/icon-180.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('timer-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    if (!saved) return fresh;
    fresh.catch(() => {});
    // Do not wait more than 2 seconds on a weak connection.
    return Promise.race([fresh, new Promise((ok) => setTimeout(() => ok(saved), 2000))]).catch(() => saved);
  })());
});
