// Offline support: serve the app from cache, refresh it in the background.
const V = 'levelup-v1';
const FILES = ['./', 'index.html', 'config.js', 'css/app.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png',
  'js/main.js', 'js/util.js', 'js/store.js', 'js/sync.js', 'js/game.js', 'js/quests.js', 'js/league.js', 'js/fx.js', 'js/import.js',
  'js/views/today.js', 'js/views/path.js', 'js/views/quests.js', 'js/views/league.js', 'js/views/hoops.js', 'js/views/lift.js',
  'js/views/goals.js', 'js/views/progress.js', 'js/views/settings.js', 'js/views/chart.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.includes('/rest/v1/') || u.pathname.includes('/auth/v1/')) return;
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: u.origin === location.origin });
    const net = fetch(e.request).then(r => { if (r.ok && (u.origin === location.origin || u.host.includes('fonts.'))) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
