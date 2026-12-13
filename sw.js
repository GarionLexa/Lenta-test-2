const VERSION = 'lenta-v1';
const PRECACHE = `${VERSION}-precache`;
const RUNTIME = `${VERSION}-runtime`;
const PRECACHE_URLS = ['./','./index.html','./animations.css','./data.js','./data_services.js','./app-offline.js','./manifest.json','./icon.png'];
self.addEventListener('install', (event) => { event.waitUntil(caches.open(PRECACHE).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (event) => { event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith('lenta-') && key !== PRECACHE && key !== RUNTIME).map((key) => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (event) => {
  const { request } = event; if (request.method !== 'GET') return; const url = new URL(request.url);
  if (request.mode === 'navigate') { event.respondWith(networkFirst(request, PRECACHE, './index.html')); return; }
  if (/\.(?:css|js|woff2?)$/.test(url.pathname)) { event.respondWith(staleWhileRevalidate(request, RUNTIME)); return; }
  if (/\.(?:png|jpg|jpeg|svg|webp|mp3)$/.test(url.pathname)) { event.respondWith(cacheFirst(request, RUNTIME)); return; }
  event.respondWith(fetch(request).catch(() => caches.match(request)));
});
async function networkFirst(request, cacheName, fallbackUrl) { const cache = await caches.open(cacheName); try { const network = await fetch(request); if (network.ok) cache.put(request, network.clone()); return network; } catch { return (await cache.match(request)) || caches.match(fallbackUrl); } }
async function staleWhileRevalidate(request, cacheName) { const cache = await caches.open(cacheName); const cached = await cache.match(request); const network = fetch(request).then((response) => { if (response.ok) cache.put(request, response.clone()); return response; }).catch(() => null); return cached || network; }
async function cacheFirst(request, cacheName) { const cache = await caches.open(cacheName); const cached = await cache.match(request); if (cached) return cached; const network = await fetch(request); if (network.ok) cache.put(request, network.clone()); return network; }
self.addEventListener('push', (event) => { let data = {}; try { data = event.data ? event.data.json() : {}; } catch { data = { title: 'ЛЕНТА', body: event.data ? event.data.text() : 'Новое уведомление' }; } const title = data.title || 'ЛЕНТА: Мониторинг доставок'; const options = { body: data.body || 'Откройте приложение, чтобы посмотреть подробности', icon: './icon.png', badge: './icon.png', vibrate: [100, 50, 100], data: { url: data.url || './', ...data.data }, actions: data.actions || [ { action: 'open', title: 'Открыть' }, { action: 'close', title: 'Закрыть' } ] }; event.waitUntil(self.registration.showNotification(title, options)); });
self.addEventListener('notificationclick', (event) => { event.notification.close(); if (event.action === 'close') return; const targetUrl = event.notification.data?.url || './'; event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => { for (const client of clientList) { if ('focus' in client) { client.navigate(targetUrl); return client.focus(); } } if (clients.openWindow) return clients.openWindow(targetUrl); })); });
self.addEventListener('periodicsync', (event) => { if (event.tag === 'lenta-data-sync') { event.waitUntil(refreshDataCache()); } });
async function refreshDataCache() { const cache = await caches.open(RUNTIME); for (const url of ['./data.js', './data_services.js']) { try { const response = await fetch(url, { cache: 'no-store' }); if (response.ok) await cache.put(url, response); } catch {} } }
