// Réseau d'abord (mises à jour immédiates), cache en secours (hors-ligne). Données marché jamais mises en cache.
const CACHE = 'miniview-v3';
const ASSETS = ['./', './index.html', './indicators.js', './drawings.js', './manifest.json', './icon.svg',
  'https://unpkg.com/lightweight-charts@5.0.9/dist/lightweight-charts.standalone.production.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).hostname.includes('binance')) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
