const CACHE = 'miniview-v1';
const ASSETS = ['./', './index.html', './manifest.json', './icon.svg',
  'https://unpkg.com/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.hostname.includes('binance')) return; // données marché : toujours réseau
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
