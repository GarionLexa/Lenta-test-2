(function () {
  'use strict';
  const VAPID_PUBLIC_KEY = 'BEl62iUYgUivxIkv69yViEuiBIa40HI80NM7e-3q7z-YwBQ8rqL5R9jq2r1uF9z0nO0uYcXhVN3jLuKzP1QqEs'; // Замени на свой
  const PUSH_SERVER = './api';
  function updateOfflineBanner() { const banner = document.getElementById('offlineBanner'); if (!banner) return; banner.classList.toggle('hidden', navigator.onLine); }
  window.addEventListener('online', updateOfflineBanner); window.addEventListener('offline', updateOfflineBanner); document.addEventListener('DOMContentLoaded', updateOfflineBanner);
  document.addEventListener('visibilitychange', () => { document.documentElement.classList.toggle('paused', document.hidden); });
  document.addEventListener('click', (e) => { if (e.target.closest('.tactile-btn') && navigator.vibrate) navigator.vibrate(8); }, { passive: true });
  const modalStack = [];
  function pushModalState(id) { history.pushState({ modal: id }, '', location.href); modalStack.push(id); }
  window.openModal = function (id) { const el = document.getElementById(id); if (!el) return; el.classList.remove('hidden'); pushModalState(id); };
  window.addEventListener('popstate', () => { if (modalStack.length > 0) { const last = modalStack.pop(); const el = document.getElementById(last); if (el) el.classList.add('hidden'); if (modalStack.length > 0) history.pushState({ modal: modalStack[modalStack.length - 1] }, '', location.href); } });
  ['navModal', 'contactsModal', 'monetkaModal', 'mechanicModal', 'calendarModal', 'storePickerModal', 'techPickerModal'].forEach((id) => {
    const el = document.getElementById(id); if (!el) return;
    new MutationObserver((mutations) => { mutations.forEach((m) => { if (m.attributeName === 'class') { const hidden = el.classList.contains('hidden'); if (!hidden && !modalStack.includes(id)) pushModalState(id); } }); }).observe(el, { attributes: true });
  });
  function ensureToastContainer() { let c = document.getElementById('toastContainer'); if (!c) { c = document.createElement('div'); c.id = 'toastContainer'; c.style.cssText = 'position:fixed;bottom:calc(1rem + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:400;display:flex;flex-direction:column;gap:.5rem;pointer-events:none;width:calc(100% - 2rem);max-width:24rem;'; document.body.appendChild(c); } return c; }
  window.toast = function (message, kind = 'info', ms = 2600) { const c = ensureToastContainer(); const t = document.createElement('div'); const colors = { info: 'bg-gray-900/90 text-white', success: 'bg-emerald-600 text-white', error: 'bg-red-600 text-white', warn: 'bg-amber-500 text-white' }; t.className = colors[kind] || colors.info; t.style.cssText = 'padding:.75rem 1rem;border-radius:.9rem;font-size:.8rem;font-weight:600;box-shadow:0 10px 30px -5px rgba(0,0,0,.3);opacity:0;transform:translateY(10px);transition:all .25s ease;pointer-events:auto;backdrop-filter:blur(8px);'; t.textContent = message; c.appendChild(t); requestAnimationFrame(() => { t.style.opacity = '1'; t.style.transform = 'translateY(0)'; }); setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateY(10px)'; setTimeout(() => t.remove(), 300); }, ms); };
  let musicLoaded = false;
  function loadMusicOnce() { if (musicLoaded) return; musicLoaded = true; const audio = document.getElementById('bgMusic'); if (audio) audio.load(); }
  document.addEventListener('click', loadMusicOnce, { once: true, passive: true }); document.addEventListener('touchstart', loadMusicOnce, { once: true, passive: true });
  let refreshing = false;
  if ('serviceWorker' in navigator) { navigator.serviceWorker.addEventListener('controllerchange', () => { if (refreshing) return; if (sessionStorage.getItem('sw_reloaded') === '1') return; sessionStorage.setItem('sw_reloaded', '1'); refreshing = true; window.location.reload(); }); }
  function urlBase64ToUint8Array(base64String) { const padding = '='.repeat((4 - (base64String.length % 4)) % 4); const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/'); const rawData = window.atob(base64); return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0))); }
  async function subscribeToPush() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) { toast('Push не поддерживается', 'warn'); return false; }
    if (Notification.permission === 'denied') { toast('Уведомления заблокированы в браузере', 'error'); return false; }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') { toast('Разрешение не выдано', 'warn'); return false; }
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) });
      await fetch(`${PUSH_SERVER}/subscribe`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub) });
      localStorage.setItem('push_subscribed', '1'); toast('Уведомления включены ✅', 'success'); updatePushBanner(); return true;
    } catch (err) { console.error('[push] subscribe error', err); toast('Не удалось подписаться: ' + (err.message || err), 'error'); return false; }
  }
  window.enablePush = subscribeToPush;
  function updatePushBanner() {
    const existing = document.getElementById('pushBanner'); if (existing) existing.remove(); if (!('PushManager' in window)) return; if (Notification.permission === 'granted' && localStorage.getItem('push_subscribed') === '1') return; if (localStorage.getItem('push_dismissed') === '1') return;
    const banner = document.createElement('div'); banner.id = 'pushBanner'; banner.className = 'glass-panel'; banner.style.cssText = 'position:fixed;bottom:calc(1rem + env(safe-area-inset-bottom));left:1rem;right:1rem;z-index:300;padding:.9rem 1rem;border-radius:1.1rem;display:flex;align-items:center;gap:.75rem;box-shadow:0 20px 40px -10px rgba(0,0,0,.25);';
    banner.innerHTML = '<div style="font-size:1.6rem">🔔</div><div style="flex:1;min-width:0"><div style="font-weight:700;font-size:.82rem;color:inherit">Включить уведомления?</div><div style="font-size:.7rem;opacity:.7">Напомним о сменах и прибытии на ТК</div></div><button id="pushEnableBtn" style="background:#6366f1;color:#fff;border:none;border-radius:.7rem;padding:.55rem .8rem;font-weight:700;font-size:.75rem;cursor:pointer">Вкл</button><button id="pushDismissBtn" style="background:transparent;border:none;color:#9ca3af;font-size:1.1rem;cursor:pointer;padding:.2rem .4rem">✕</button>';
    document.body.appendChild(banner);
    document.getElementById('pushEnableBtn').addEventListener('click', subscribeToPush);
    document.getElementById('pushDismissBtn').addEventListener('click', () => { localStorage.setItem('push_dismissed', '1'); banner.remove(); });
  }
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; });
  window.installPWA = async function () { if (!deferredPrompt) { toast('Установка недоступна', 'warn'); return; } deferredPrompt.prompt(); const { outcome } = await deferredPrompt.userChoice; if (outcome === 'accepted') toast('Приложение установлено', 'success'); deferredPrompt = null; };
  document.addEventListener('DOMContentLoaded', () => { updatePushBanner(); if ('serviceWorker' in navigator) { navigator.serviceWorker.ready.then((reg) => { if ('periodicSync' in reg) { reg.periodicSync.register('lenta-data-sync', { minInterval: 24 * 60 * 60 * 1000 }).catch(() => {}); } }).catch(() => {}); } });
})();
