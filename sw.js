const CACHE_NAME = 'lenta-offline-v7';
const ASSETS = [
'./',
'./index.html',
'./data.js',
'./data_services.js',
'./stories.js',
'./animations.css',
'./voice_and_push.js',
'./icon.png',
'./road-icon.png',
'./music.mp3',
'./manifest.json',
'./offline.html'
];
const EXTERNAL_ASSETS = [
'tailwindcss.com',
'googleapis.com'
];
self.addEventListener('install', (e) => {
self.skipWaiting();
e.waitUntil(
caches.open(CACHE_NAME).then(async (cache) => {
for (const url of [...ASSETS, ...EXTERNAL_ASSETS]) {
try { await cache.add(url); } catch (err) { console.warn('[SW] Skip:', url); }
}
})
);
});
self.addEventListener('activate', (e) => {
e.waitUntil(
caches.keys()
.then((keys) => Promise.all(keys.map((key) => (key !== CACHE_NAME ? caches.delete(key) : null))))
.then(() => self.clients.claim())
);
});
self.addEventListener('message', (e) => {
if (e.data === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('notificationclick', (e) => {
e.notification.close();
e.waitUntil(
clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
for (const client of list) {
if ('focus' in client) return client.focus();
}
if (clients.openWindow) return clients.openWindow('./index.html');
})
);
});
self.addEventListener('fetch', (e) => {
const req = e.request;
if (req.method !== 'GET') return;
if (req.mode === 'navigate') {
e.respondWith(
fetch(req)
.then((res) => { const c = res.clone(); caches.open(CACHE_NAME).then((cache) => cache.put(req, c)); return res; })
.catch(() => caches.match('./index.html').then((r) => r || caches.match('./offline.html')))
);
return;
}
e.respondWith(
caches.match(req).then((cached) => {
const net = fetch(req).then((res) => {
if (res && res.status === 200) { const c = res.clone(); caches.open(CACHE_NAME).then((cache) => cache.put(req, c)); }
return res;
}).catch(() => cached);
return cached || net;
})
);
});
