/* Hook service worker. __BUILD_ID__ подставляется при сборке — из-за этого
   файл меняется с каждым деплоем, и браузер сам ставит новую версию. */
const BUILD = '__BUILD_ID__';
const CACHE = `hook-${BUILD}`;
const SCOPE = self.registration.scope;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase и прочее не трогаем

  // страница: сначала сеть (чтобы получить свежую версию), офлайн — из кэша
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => { caches.open(CACHE).then((c) => c.put(SCOPE, res.clone())); return res; })
        .catch(() => caches.match(SCOPE))
    );
    return;
  }

  // файлы с хэшем в имени не меняются — берём из кэша
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
        return res;
      }))
    );
    return;
  }

  // остальное (иконки, манифест): из кэша, но в фоне обновляем
  event.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
