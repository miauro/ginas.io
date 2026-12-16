// Sube la versión al publicar cambios para forzar la recarga de la caché.
const V = 'b27-v1';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './data/inicial.json',
  './js/app.js', './js/util.js', './js/store.js', './js/gist.js', './js/engine.js', './js/ui.js',
  './js/sesion.js', './js/vistas.js', './js/ajustes.js', './js/charts.js',
  './vendor/phosphor/style.css', './vendor/phosphor/Phosphor.woff2',
  './vendor/phosphor/fill.css', './vendor/phosphor/Phosphor-Fill.woff2',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-180.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Caché primero y actualización en segundo plano (solo mismo origen).
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: true });
    const red = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || red;
  }));
});
