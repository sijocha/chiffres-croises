/* Somme Toute — service worker : réseau d'abord, cache en secours (jeu hors ligne en solo) */
const CACHE = 'st-v18';
const ASSETS = ['./', 'index.html', 'css/app.css', 'css/craie.css', 'css/dieter.css', 'js/engine.js', 'js/puzzles.js', 'js/net.js', 'js/app.js', 'js/touch.js', 'js/warp.js', 'js/splash.js', 'js/worker.js', 'fonts/fonts.css', 'vendor/supabase-2.119.0.js', 'vendor/qrcode-2.0.4.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // no-cache : toujours vérifier auprès du serveur, pour ne jamais mélanger deux versions
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

// notification push envoyée par le serveur (coup joué, ami qui rejoint…)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const apple = /iPhone|iPad|iPod|Macintosh/.test(self.navigator.userAgent);
    // jeu à l'écran : il affiche déjà le coup (sauf iPhone, qui exige une notification à chaque envoi)
    if (!apple && list.some(c => c.visibilityState === 'visible' && c.focused)) return;
    await self.registration.showNotification(d.title || 'Somme Toute', {
      body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png',
      tag: d.tag || 'cc', renotify: true, data: { code: d.code, url: d.code ? './?join=' + d.code : './' }
    });
  })());
});

// toucher une notification ramène dans la bonne partie
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const data = e.notification.data || {};
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) { c.postMessage({ type: 'open', code: data.code }); return c.focus(); }
    return self.clients.openWindow(data.url || './');
  }));
});
