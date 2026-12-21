// Offline support: always load the newest version when online; fall back to the saved copy when offline.
const V = 'levelup-v13';
const FILES = ['./', 'index.html', 'config.js', 'css/app.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png',
  'js/main.js', 'js/util.js', 'js/store.js', 'js/sync.js', 'js/game.js', 'js/quests.js', 'js/league.js', 'js/fx.js', 'js/import.js',
  'js/views/today.js', 'js/views/path.js', 'js/views/quests.js', 'js/views/league.js', 'js/views/hoops.js', 'js/views/lift.js',
  'js/views/goals.js', 'js/views/progress.js', 'js/views/settings.js', 'js/views/chart.js',
  'js/views/shop.js', 'js/views/money.js', 'js/views/body.js', 'js/vault.js', 'js/views/review.js', 'js/urge.js', 'js/push.js', 'js/routine.js', 'js/sick.js', 'js/views/wrapped.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.includes('/rest/v1/') || u.pathname.includes('/auth/v1/')) return;
  const own = u.origin === location.origin;
  e.respondWith(caches.open(V).then(async c => {
    try {
      const r = await fetch(e.request, own ? { cache: 'no-cache' } : {});
      if (r.ok && (own || u.host.includes('fonts.'))) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      const hit = await c.match(e.request, { ignoreSearch: own });
      if (hit) return hit;
      throw err;
    }
  }));
});

// Reminders
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Level up', {
    body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: d.tag || 'levelup', renotify: true, data: { url: d.url || '#today' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL('./' + (e.notification.data?.url || '#today'), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) if (c.url.startsWith(self.registration.scope)) { c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
