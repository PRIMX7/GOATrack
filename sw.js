/* GOATrack — fonctionnement hors ligne : le code de l'app est mis en cache.
   Réseau d'abord (pour recevoir les mises à jour), cache si pas de connexion.
   Les données ne passent jamais par ici : elles restent dans la base du navigateur. */
const CACHE = 'goatrack-v11';
const SHELL = ['./', 'index.html', 'css/style.css', 'fonts/overpass.woff2', 'js/xlsx-reader.js', 'js/xls-reader.js', 'js/xlsx-writer.js', 'js/model.js', 'js/charts.js', 'js/scenes.js', 'js/sync.js', 'js/app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
