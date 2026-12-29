/* Somme Toute — service worker.
   La page vient du réseau (copie gardée hors ligne ou si la connexion traîne) ; tout le reste sort du téléphone.
   Chaque mise en ligne a son numéro : les fichiers marqués ?v= ne changent jamais, inutile de les redemander. */
const CACHE = 'st-v18', V = CACHE.slice(3);
const CODE = ['css/app.css', 'css/craie.css', 'css/dieter.css', 'fonts/fonts.css', 'js/engine.js', 'js/puzzles.js', 'js/net.js', 'js/backup.js', 'js/app.js', 'js/touch.js', 'js/warp.js', 'js/splash.js', 'js/worker.js'].map(f => f + '?v=' + V);
const ASSETS = ['./', 'index.html', ...CODE, 'vendor/supabase-2.119.0.js', 'vendor/qrcode-2.0.4.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== location.origin) return;
  const net = () => fetch(q, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(q, c)); } return r; });
  const old = () => caches.match(q, { ignoreSearch: true });
  // fichiers numérotés, images, polices : la copie d'abord
  if (/^(?!dev$)\w+$/.test(u.searchParams.get('v') || '') || /\/(tex|fonts|vendor|icons)\//.test(u.pathname)) { e.respondWith(caches.match(q).then(r => r || net().catch(old))); return; }
  // la page : le réseau, sinon la copie ; au bout de trois secondes d'attente aussi
  const live = net(); e.waitUntil(live.catch(() => {}));
  const slow = q.mode === 'navigate' ? new Promise(ok => setTimeout(ok, 3000)).then(old).then(r => r || live) : live;
  e.respondWith(Promise.race([live, slow]).catch(old));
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
