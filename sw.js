/* =========================================================================
   Service worker: офлайн-кэш оболочки приложения
   ========================================================================= */
const CACHE_NAME = 'lenta-logistics-v2';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.core.js',
  './app.shifts.js',
  './app.proximity.js',
  './app.pwa.js',
  './data/stores.js',
  './data/tech.js',
  './data/stories.js',
  './data/contacts.js',
  './manifest.json',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
      .catch(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_NAME) return caches.delete(key);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

/* Клик по уведомлению о приближении: «Отметить прибытие» / «Позже» */
self.addEventListener('notificationclick', function (event) {
  const data = (event.notification && event.notification.data) || {};
  event.notification.close();

  if (event.action === 'snooze') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clients) {
        clients.forEach(function (client) { client.postMessage({ type: 'SNOOZE', tk: data.tk }); });
      })
    );
    return;
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clients) {
      for (let i = 0; i < clients.length; i++) {
        const client = clients[i];
        if (client && 'focus' in client) {
          client.postMessage({ type: 'ARRIVE', tk: data.tk });
          return client.focus();
        }
      }
      if (self.clients.openWindow && data.tk) {
        return self.clients.openWindow('./index.html?arrive=' + encodeURIComponent(data.tk));
      }
      return null;
    })
  );
});

/* Заготовка под серверные push-уведомления (VAPID) */
self.addEventListener('push', function (event) {
  let payload = { title: 'ЛЕНТА · Логистика', body: 'Новое уведомление' };
  try { if (event.data) payload = event.data.json(); } catch (e) {}
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: 'assets/icon-192.png',
      badge: 'assets/icon-192.png',
      data: payload.data || {},
      actions: payload.actions || [{ action: 'arrive', title: '✅ Отметить прибытие' }]
    })
  );
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request).then(function (cached) {
      const network = fetch(request).then(function (response) {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      }).catch(function () {
        return cached || caches.match('./index.html');
      });
      return cached || network;
    })
  );
});
