const NOTIFY_RADIUS_METERS = 450;
const COOLDOWN_MS = 60 * 60 * 1000;
const notifiedStores = new Map();
let wakeLock = null;
async function keepScreenAwake() {
try {
if ('wakeLock' in navigator && !wakeLock) {
wakeLock = await navigator.wakeLock.request('screen');
wakeLock.addEventListener('release', () => { wakeLock = null; });
}
} catch (err) {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepScreenAwake(); });
function speakText(text) {
if (!('speechSynthesis' in window)) return;
window.speechSynthesis.cancel();
const u = new SpeechSynthesisUtterance(text);
u.lang = 'ru-RU';
u.rate = 1.05;
window.speechSynthesis.speak(u);
}
function getDistanceMeters(lat1, lon1, lat2, lon2) {
const R = 6371e3, rad = Math.PI / 180;
const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
async function sendArrivalPush(title, body, storeId) {
speakText(${title}. ${body});
if (Notification.permission !== 'granted') return;
const options = {
body: body,
icon: './icon.png',
badge: './icon.png',
tag: arrival-${storeId},
renotify: true,
requireInteraction: true,
vibrate: [300, 100, 300]
};
try {
const reg = await navigator.serviceWorker.ready;
await reg.showNotification(title, options);
} catch (e) {
new Notification(title, options);
}
}
function checkProximityAndNotify(userLat, userLon) {
const now = Date.now();
if (window.storeCoords) {
for (const [id, coords] of Object.entries(window.storeCoords)) {
const dist = Math.round(getDistanceMeters(userLat, userLon, coords.lat, coords.lon));
if (dist <= NOTIFY_RADIUS_METERS && (now - (notifiedStores.get(id) || 0) > COOLDOWN_MS)) {
notifiedStores.set(id, now);
sendArrivalPush(Вы подъехали к ТК #${id}, До точки ${dist} м. Нажмите, чтобы отметиться., id);
}
}
}
}
function startReliableGpsRadar() {
if (!('geolocation' in navigator)) return;
keepScreenAwake();
navigator.geolocation.watchPosition(
(pos) => checkProximityAndNotify(pos.coords.latitude, pos.coords.longitude),
(err) => console.warn('[GPS]:', err.message),
{ enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
);
}
function initVoiceSearch(micBtnId = 'micBtn', searchInputId = 'searchInput') {
const micBtn = document.getElementById(micBtnId);
const searchInput = document.getElementById(searchInputId);
if (!micBtn || !searchInput) return;
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SpeechRecognition) { micBtn.style.display = 'none'; return; }
const recognition = new SpeechRecognition();
recognition.lang = 'ru-RU';
recognition.interimResults = false;
micBtn.addEventListener('click', () => {
if (micBtn.classList.contains('mic-listening')) { recognition.stop(); return; }
try { recognition.start(); } catch (e) {}
});
recognition.onstart = () => micBtn.classList.add('mic-listening');
recognition.onend = () => micBtn.classList.remove('mic-listening');
recognition.onerror = () => micBtn.classList.remove('mic-listening');
recognition.onresult = (e) => {
const text = e.results[0][0].transcript.replace(/.$/, '').trim();
searchInput.value = text;
searchInput.dispatchEvent(new Event('input', { bubbles: true }));
speakText(Ищу ${text});
};
}
document.addEventListener('DOMContentLoaded', () => {
initVoiceSearch();
startReliableGpsRadar();
});
