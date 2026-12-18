/* =========================================================================
   ЛЕНТА · Логистика — ядро: данные, карточки, поиск, навигация, сцена
   ========================================================================= */

/* ------------------------------------------------------------- Утилиты -- */
function $(sel, root) { return (root || document).querySelector(sel); }
function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function escJs(value) {
  return String(value == null ? '' : value).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ');
}
function jsArg(value) { return "'" + escJs(value) + "'"; }
function escapeRegExp(value) {
  return String(value).replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
}
function debounce(fn, delay) {
  var timer;
  return function () {
    var args = arguments, ctx = this;
    clearTimeout(timer);
    timer = setTimeout(function () { fn.apply(ctx, args); }, delay || 180);
  };
}
function lsGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function lsSet(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }
function lsGetJson(key, fallback) {
  var raw = lsGet(key);
  if (raw == null) return fallback;
  try { return JSON.parse(raw); } catch (e) { return fallback; }
}
function lsSetJson(key, value) { lsSet(key, JSON.stringify(value)); }
function todayStr(d) {
  var t = d || new Date();
  var m = String(t.getMonth() + 1).padStart(2, '0');
  var day = String(t.getDate()).padStart(2, '0');
  return t.getFullYear() + '-' + m + '-' + day;
}
function plural(n, one, few, many) {
  var n10 = n % 10, n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return one;
  if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
  return many;
}

/* --------------------------------------------------------------- Тосты -- */
var toastTimer = null;
var toastAction = null;
function showToast(message, onClick) {
  var node = $('#toast');
  if (!node) return;
  node.textContent = message;
  node.classList.add('is-on');
  toastAction = typeof onClick === 'function' ? onClick : null;
  node.classList.toggle('is-clickable', !!toastAction);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    node.classList.remove('is-on');
    toastAction = null;
    node.classList.remove('is-clickable');
  }, onClick ? 6000 : 2600);
}
document.addEventListener('click', function (e) {
  var node = $('#toast');
  if (node && e.target === node && toastAction) {
    var action = toastAction;
    toastAction = null;
    node.classList.remove('is-on', 'is-clickable');
    action();
  }
});

/* ------------------------------------------------------------- Модалки -- */
function openModal(id) {
  var node = document.getElementById(id);
  if (!node) return;
  node.classList.add('is-open');
  document.body.style.overflow = 'hidden';
}
function closeModal(id) {
  var node = document.getElementById(id);
  if (!node) return;
  node.classList.remove('is-open');
  if (!$$('.modal.is-open').length) document.body.style.overflow = '';
}
function closeAllModals() {
  $$('.modal.is-open').forEach(function (m) { m.classList.remove('is-open'); });
  document.body.style.overflow = '';
}
document.addEventListener('click', function (e) {
  var closer = e.target.closest('[data-close]');
  if (closer) { closeModal(closer.getAttribute('data-close')); return; }
  if (e.target.classList && e.target.classList.contains('modal')) closeModal(e.target.id);
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') closeAllModals();
  if (e.key === '/' && document.activeElement !== $('#searchInput')) {
    e.preventDefault();
    var input = $('#searchInput');
    if (input) input.focus();
  }
});

/* --------------------------------------------------- Тема и размер шрифта -- */
function currentTheme() { return document.documentElement.getAttribute('data-theme') || 'light'; }
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  lsSet('lenta_theme', theme);
  var meta = $('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0f1115' : '#004182');
  var icon = $('#themeIcon');
  if (icon) {
    icon.innerHTML = theme === 'dark'
      ? '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.4M12 19.6V22M4.2 4.2l1.7 1.7M18.1 18.1l1.7 1.7M2 12h2.4M19.6 12H22M4.2 19.8l1.7-1.7M18.1 5.9l1.7-1.7"/>'
      : '<path d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"/>';
  }
}
function toggleTheme() {
  var next = currentTheme() === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  showToast(next === 'dark' ? '🌙 Тёмная тема' : '☀️ Светлая тема');
  playTickSound();
}

var TEXT_SIZES = ['A', 'A+', 'A++'];
function applyTextSize(size) {
  var html = document.documentElement;
  html.classList.toggle('large-text', size === 1);
  html.classList.toggle('very-large-text', size === 2);
  lsSet('lenta_text_size', String(size));
  var btn = $('#textSizeBtn');
  if (btn) btn.textContent = TEXT_SIZES[size] || 'A';
}
function toggleTextSize() {
  var size = parseInt(lsGet('lenta_text_size') || '0', 10);
  size = size >= 2 ? 0 : size + 1;
  applyTextSize(size);
  showToast('Размер текста: ' + (TEXT_SIZES[size] || 'A'));
  playTickSound();
}

/* --------------------------------------------------------------- Звук -- */
var audioCtx = null, engineOsc = null, engineGain = null, audioReady = false;
function unlockAudio() {
  if (audioReady) return;
  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    audioCtx = new AC();
    engineOsc = audioCtx.createOscillator();
    engineGain = audioCtx.createGain();
    var filter = audioCtx.createBiquadFilter();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 38;
    filter.type = 'lowpass';
    filter.frequency.value = 160;
    engineGain.gain.value = 0;
    engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(audioCtx.destination);
    engineOsc.start();
    audioReady = true;
  } catch (e) { audioReady = false; }
}
document.addEventListener('touchstart', unlockAudio, { passive: true, once: true });
document.addEventListener('mousedown', unlockAudio, { passive: true, once: true });

function playTickSound() {
  if (!audioReady || !audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(220, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(45, audioCtx.currentTime + 0.02);
    gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.02);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + 0.03);
  } catch (e) {}
}
function playEngineSound(speed) {
  if (!audioReady || !audioCtx || !engineGain) return;
  try {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    var vol = Math.min(0.08, speed * 0.012);
    engineGain.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.1);
    engineOsc.frequency.setTargetAtTime(Math.min(70, 38 + speed * 22), audioCtx.currentTime, 0.1);
    setTimeout(function () {
      if (!engineGain) return;
      engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.25);
    }, 160);
  } catch (e) {}
}

/* ---------------------------------------------------------- Разбор данных -- */
var CITY_ORDER = ['Екатеринбург', 'Березовский', 'Бобровка', 'Каменск-Уральский', 'Нижний Тагил',
  'Челябинск', 'Магнитогорск', 'Миасс', 'Южноуральск', 'Уфа', 'Пермь', 'Курган', 'Тюмень', 'Тобольск',
  'Ханты-Мансийск', 'Нефтеюганск', 'Сургут', 'Ноябрьск', 'Нижневартовск', 'Новосибирск', 'Москва', 'Санкт-Петербург'];

var BRAND_META = {
  'ЛЕНТА': { emoji: '🏬', accent: '#fdcb05', label: function (s) { return 'ТК ' + s.tk; } },
  "О'КЕЙ": { emoji: '🛒', accent: '#ef4444', label: function () { return 'ГИПЕРМАРКЕТ'; } },
  'РЦ МОЛЛ': { emoji: '🏭', accent: '#a855f7', label: function () { return 'СКЛАД'; } },
  'МОНЕТКА': { emoji: '🪙', accent: '#f97316', label: function (s) { return 'РЦ ' + s.tk; } }
};

function detectBrand(address, tk) {
  var a = String(address || '').toLowerCase();
  if (a.indexOf('окей') !== -1 || tk === '929929') return "О'КЕЙ";
  if (a.indexOf('молл') !== -1) return 'РЦ МОЛЛ';
  if (a.indexOf('монетка') !== -1 || (String(tk).indexOf('92') === 0 && String(tk).length > 3)) return 'МОНЕТКА';
  return 'ЛЕНТА';
}

function parseStores(raw) {
  var out = [];
  String(raw || '').trim().split('\n').forEach(function (line, index) {
    var cols = line.split('\t');
    if (cols.length < 4) cols = line.split('|').map(function (c) { return c.trim(); });
    cols = cols.map(function (c) { return c ? c.trim() : '-'; });
    if (cols.length < 4) return;
    out.push({
      id: 'store_' + index,
      tk: cols[0],
      route: cols[1],
      address: cols[2],
      city: cols[3],
      rc1: cols[4] || '-',
      rc2: cols[5] || '-',
      is24_7: cols[7] === 'Да',
      start: cols[8] || '-',
      end: cols[9] || '-',
      brand: detectBrand(cols[2], cols[0])
    });
  });
  out.sort(function (a, b) {
    var ia = CITY_ORDER.indexOf(a.city); if (ia === -1) ia = 999;
    var ib = CITY_ORDER.indexOf(b.city); if (ib === -1) ib = 999;
    if (ia !== ib) return ia - ib;
    return String(a.tk).localeCompare(String(b.tk), undefined, { numeric: true });
  });
  return out;
}

var stores = parseStores(window.rawData);
var customTechPoints = lsGetJson('lenta_custom_tech', []) || [];
var favorites = lsGetJson('lenta_favs', []) || [];
var visitCount = parseInt(lsGet('lenta_visits') || '0', 10);
var userLocation = null;
var isSortedByDistance = false;
var selectedCityFilter = 'all';
var isTechMode = false;
var selectedTechType = 'all';

function getTechStations() {
  var base = (window.techStations || []).slice();
  return base.concat(customTechPoints);
}

function cleanAddress(address) {
  return String(address || '')
    .replace(/ООО\s*"?Лента"?\s*,?\s*/gi, '')
    .replace(/ООО\s*ОКЕЙ\s*,?\s*/gi, '')
    .replace(/РЦ\s*"?Монетка"?\s*,?\s*/gi, '')
    .replace(/РЦ\s*Молл\s*,?\s*/gi, '')
    .trim();
}

function smartNavQuery(city, address) {
  var text = String(address || '');
  text = text.replace(/ООО\s*["']?Лента["']?\s*,?\s*/gi, '');
  text = text.replace(/ООО\s*ОКЕЙ\s*,?\s*/gi, '');
  text = text.replace(/РЦ\s*["']?Монетка["']?\s*,?\s*/gi, '');
  text = text.replace(/РЦ\s*Молл\s*,?\s*/gi, '');
  text = text.replace(/\b\d{6}\b,?\s*/g, '');
  text = text.replace(/Свердловская\s+обл(?:асть|\.)?\s*,?\s*/gi, '');
  text = text.replace(/Тюменская\s+обл(?:асть|\.)?\s*,?\s*/gi, '');
  text = text.replace(/Челябинская\s+обл(?:асть|\.)?\s*,?\s*/gi, '');
  text = text.replace(/Курганская\s+обл(?:асть|\.)?\s*,?\s*/gi, '');
  text = text.replace(/Ханты-?Мансийский\s+Автономный\s+округ[^-]*?-?\s*Югра,?\s*/gi, '');
  text = text.replace(/Ханты-Мансийский\s+Автономный\s+округ,?\s*/gi, '');
  text = text.replace(/Ямало-Ненецкий\s+АО,?\s*/gi, '');
  text = text.replace(/Пермский\s+край,?\s*/gi, '');
  text = text.replace(/Екатеринбург\s+г\.о\.?,?\s*/gi, '');
  text = text.replace(/г\.о\.?,?\s*/gi, '');
  text = text.replace(/г\.\s*[А-Яа-я-]+,?\s*/g, '');
  if (city) text = text.replace(new RegExp('\\b' + escapeRegExp(city) + '\\b\\s*,?\\s*', 'gi'), '');
  text = text.replace(/[\/\\]/g, ' ').replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  return city ? city + ' ' + text : text;
}

function timeLeftHtml(timeStr) {
  if (!timeStr || timeStr === '-' || timeStr.indexOf('-') === -1) return '';
  var parts = timeStr.split('-');
  var startParts = parts[0].split(':');
  var endParts = (parts[1] || '').split(':');
  var sh = parseInt(startParts[0], 10);
  var sm = parseInt(startParts[1] || '0', 10);
  var eh = parseInt(endParts[0], 10);
  var em = parseInt(endParts[1] || '0', 10);
  if (isNaN(sh) || isNaN(eh)) return '';
  var now = new Date();
  var nowMin = now.getHours() * 60 + now.getMinutes();
  var start = sh * 60 + sm;
  var end = eh * 60 + em;
  var inProgress = start <= end
    ? (nowMin >= start && nowMin <= end)
    : (nowMin >= start || nowMin <= end);
  if (inProgress) {
    return '<div class="fs-11 fw-8" style="color:#059669">🔥 Разгрузка идёт</div>';
  }
  var diff = start - nowMin;
  if (diff < 0) diff += 24 * 60;
  var h = Math.floor(diff / 60), m = diff % 60;
  var color = h < 4 ? '#d97706' : 'var(--text-faint)';
  return '<div class="fs-11" style="color:' + color + '">⏱ До начала: ' + h + 'ч ' + m + 'м</div>';
}

function distanceKm(lat1, lon1, lat2, lon2) {
  var R = 6371;
  var dLat = (lat2 - lat1) * Math.PI / 180;
  var dLon = (lon2 - lon1) * Math.PI / 180;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function refreshVisitBadge() {
  var badge = $('#visitCounterBadge');
  if (badge) badge.textContent = visitCount + ' ' + plural(visitCount, 'ВИЗИТ', 'ВИЗИТА', 'ВИЗИТОВ');
}
var visitClicks = 0, visitClickTimer = null;
function handleVisitReset() {
  visitClicks++;
  if (visitClicks === 1) {
    visitClickTimer = setTimeout(function () { visitClicks = 0; }, 600);
  } else if (visitClicks === 2) {
    clearTimeout(visitClickTimer);
    visitClicks = 0;
    visitCount = 0;
    lsSet('lenta_visits', '0');
    refreshVisitBadge();
    showToast('Счётчик сброшен на 0');
    playTickSound();
  }
}

/* ------------------------------------------------------------- Избранное -- */
function toggleFav(id) {
  var idx = favorites.indexOf(id);
  if (idx === -1) favorites.push(id); else favorites.splice(idx, 1);
  lsSetJson('lenta_favs', favorites);
  renderCards();
  playTickSound();
}

/* ------------------------------------------------------- Навигация/карта -- */
function navUrl(option, query, coords) {
  var q = encodeURIComponent(query || '');
  if (option.id === 'yandex') {
    return 'https://yandex.ru/maps/?rtext=' + q + '&rtt=auto' + (coords ? '&ll=' + encodeURIComponent(coords) + '&z=16' : '');
  }
  if (option.id === '2gis') return 'https://2gis.ru/search/' + q;
  return 'https://www.google.com/maps/search/?api=1&query=' + q;
}

var currentNavTk = '';

function openNavModal(query, coords) {
  var list = $('#navOptions');
  if (!list) return;
  var html = '';
  APP_CONFIG.navOptions.forEach(function (option) {
    html += '<a class="picker-item" href="' + navUrl(option, query, coords) + '" target="_blank" rel="noopener">'
      + '<span class="ac-icon">' + option.emoji + '</span>'
      + '<span style="flex:1;min-width:0"><b>' + esc(option.label) + '</b>'
      + '<small style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(query) + '</small></span>'
      + '<span style="color:var(--text-faint)">→</span></a>';
  });
  var tk = currentNavTk;
  var custom = tk && window.customRoutes ? window.customRoutes[tk] : '';
  if (custom) {
    html += '<a class="picker-item" href="' + esc(custom) + '" target="_blank" rel="noopener">'
      + '<span class="ac-icon">🗺️</span>'
      + '<span style="flex:1"><b>Готовая карта заезда</b><small>' + esc(tk) + '</small></span>'
      + '<span style="color:var(--text-faint)">→</span></a>';
  }
  list.innerHTML = html;
  openModal('navModal');
}

function sortByNearest() {
  if (!navigator.geolocation) { showToast('Геолокация не поддерживается'); return; }
  showToast('Определяем ваше местоположение…');
  navigator.geolocation.getCurrentPosition(function (pos) {
    userLocation = { lat: pos.coords.latitude, lon: pos.coords.longitude };
    isSortedByDistance = true;
    selectedCityFilter = 'all';
    isTechMode = false;
    buildCitySlider();
    renderCards();
    showToast('Сортировка по расстоянию включена');
  }, function () {
    showToast('Не удалось определить местоположение');
  }, { enableHighAccuracy: true, timeout: 10000 });
}

/* --------------------------------------------------------- Рендер карточек -- */
function techIcon(type, name, desc) {
  var t = String(type || '').toUpperCase();
  if (t === 'СТОЯНКА') return { emoji: '🅿️', bg: 'rgba(59,130,246,.14)', fg: '#2563eb' };
  if (t === 'ШИНОМОНТАЖ') return { emoji: '🛞', bg: 'rgba(5,150,105,.14)', fg: '#059669' };
  if (t === 'АВТОМОЙКА') return { emoji: '🚿', bg: 'rgba(14,165,233,.14)', fg: '#0284c7' };
  if (t === 'КАФЕ') return { emoji: '☕', bg: 'rgba(249,115,22,.14)', fg: '#ea580c' };
  if (t === 'ЗАДАЧА' || t === 'ТОЧКА') return { emoji: '📍', bg: 'rgba(168,85,247,.14)', fg: '#7e22ce' };
  var blob = String(name || '') + ' ' + String(desc || '');
  if (/реф|холод|термо|king|carrier/i.test(blob)) return { emoji: '❄️', bg: 'rgba(6,182,212,.14)', fg: '#0891b2' };
  return { emoji: '🔧', bg: 'rgba(139,92,246,.14)', fg: '#7c3aed' };
}

function storeCardHtml(store, distance) {
  var meta = BRAND_META[store.brand] || BRAND_META['ЛЕНТА'];
  var isFav = favorites.indexOf(store.id) !== -1;
  var coords = window.storeCoords ? window.storeCoords[store.tk] : null;
  var coordsStr = coords ? coords.lat + ',' + coords.lon : '';
  var navQ = smartNavQuery(store.city, store.address);
  var mode = store.is24_7 ? 'Круглосуточно' : (store.start !== '-' ? store.start + '–' + store.end : '—');
  var rc1 = store.rc1 !== '-' ? store.rc1 : '';
  var road = store.roadService ? '<span class="tag-road">🛣️ Дорожный сервис</span>' : '';
  var visited = isVisitedToday(store.tk) ? '<span class="tag-visited">✅ Вы были сегодня</span>' : '';
  var distTag = (typeof distance === 'number' && isFinite(distance))
    ? '<span class="card-dist">' + distance.toFixed(1) + ' км</span>' : '';
  var rcTag = rc1
    ? '<div class="card-meta" style="margin:0 0 8px"><span class="tag-city">Разгрузка ' + esc(rc1) + '</span>' + timeLeftHtml(rc1) + '</div>'
    : '';
  currentNavTk = store.tk;
  return '<article class="card t-' + esc(store.brand) + '" style="--accent-line:' + meta.accent + '">'
    + '<button class="card-fav ' + (isFav ? 'is-fav' : '') + '" type="button" onclick="toggleFav(' + jsArg(store.id) + ')" title="В избранное">⭐</button>'
    + '<div class="card-top">'
    + '<div class="card-emoji" style="background:' + meta.accent + '22">' + meta.emoji + '</div>'
    + '<span class="tag">' + esc(store.brand) + '</span>'
    + road
    + visited
    + '<span class="tag-city">' + esc(store.city) + '</span>'
    + '</div>'
    + '<h3 class="card-title">' + esc(meta.label(store)) + '</h3>'
    + '<div class="card-addr">' + esc(cleanAddress(store.address)) + '</div>'
    + '<div class="card-meta"><span class="card-mode">Режим: <b>' + esc(mode) + '</b></span>' + distTag + '</div>'
    + rcTag
    + '<div class="card-actions">'
    + '<button class="btn btn-orange" type="button" onclick="openNavModal(' + jsArg(navQ) + (coordsStr ? ', ' + jsArg(coordsStr) : '') + ')">🗺️ Поехать</button>'
    + '<button class="btn btn-ghost" type="button" onclick="toggleFav(' + jsArg(store.id) + ')">' + (isFav ? '⭐ В избр.' : '☆ В избр.') + '</button>'
    + '</div></article>';
}

function techCardHtml(point, distance) {
  var isFav = favorites.indexOf(point.id) !== -1;
  var icon = techIcon(point.type, point.name, point.desc);
  var coords = (point.lat && point.lon) ? point.lat + ',' + point.lon : '';
  var navQ = point.address || point.name || '';
  var mode = point.is24_7 ? '24/7' : ((point.start && point.start !== '-') ? point.start + '–' + point.end : '—');
  var distTag = (typeof distance === 'number' && isFinite(distance))
    ? '<span class="card-dist">' + distance.toFixed(1) + ' км</span>' : '';
  var phone = point.phone
    ? '<a class="card-phone" href="tel:' + esc(String(point.phone).replace(/[^0-9+]/g, '')) + '">📞 ' + esc(point.phone) + '</a>' : '';
  var del = point.custom
    ? '<button class="card-del" type="button" onclick="deleteCustomTech(' + jsArg(point.id) + ')" title="Удалить точку">🗑️</button>' : '';
  return '<article class="card t-' + esc(point.type || 'СЕРВИС') + '">'
    + del
    + '<button class="card-fav ' + (isFav ? 'is-fav' : '') + '" type="button" onclick="toggleFav(' + jsArg(point.id) + ')" title="В избранное">⭐</button>'
    + '<div class="card-top">'
    + '<div class="card-emoji" style="background:' + icon.bg + ';color:' + icon.fg + '">' + icon.emoji + '</div>'
    + '<span class="tag">' + esc(point.type || 'СЕРВИС') + '</span>'
    + '<span class="tag-city">' + esc(point.city || '') + '</span>'
    + '</div>'
    + '<h3 class="card-title">' + esc(point.name || 'Точка') + '</h3>'
    + '<div class="card-addr">' + esc(point.address || '') + '</div>'
    + phone
    + (point.desc ? '<div class="card-desc">' + esc(point.desc) + '</div>' : '')
    + '<div class="card-meta"><span class="card-mode">Режим: <b>' + esc(mode) + '</b></span>' + distTag + '</div>'
    + '<div class="card-actions">'
    + '<button class="btn btn-orange" type="button" onclick="openNavModal(' + jsArg(navQ) + (coords ? ', ' + jsArg(coords) : '') + ')">🗺️ Поехать</button>'
    + '<button class="btn btn-ghost" type="button" onclick="toggleFav(' + jsArg(point.id) + ')">' + (isFav ? '⭐ В избр.' : '☆ В избр.') + '</button>'
    + '</div></article>';
}

function techFilterBar() {
  var types = [
    { key: 'all', label: 'Все' },
    { key: 'КАФЕ', label: 'Кафе' },
    { key: 'СТОЯНКА', label: 'Стоянки' },
    { key: 'ШИНОМОНТАЖ', label: 'Шиномонтаж' },
    { key: 'АВТОМОЙКА', label: 'Автомойка' },
    { key: 'СЕРВИС', label: 'Сервисы' },
    { key: 'favorites', label: '⭐ Избранное' }
  ];
  var html = '<div class="chips filter-bar" style="margin-bottom:6px">';
  types.forEach(function (t) {
    var on = selectedTechType === t.key;
    var cls = 'chip' + (on ? ' is-on' + (t.key === 'favorites' ? ' yellow' : (t.key === 'all' ? '' : ' orange')) : '');
    html += '<button class="' + cls + '" type="button" onclick="setTechType(' + jsArg(t.key) + ')">' + t.label + '</button>';
  });
  html += '<button class="chip" type="button" style="background:#059669;color:#fff;border-color:#059669" onclick="openAddTechModal()">➕ Своя точка</button>';
  html += '</div>';
  return html;
}

function setTechType(type) {
  selectedTechType = type;
  renderCards();
}

function renderCards() {
  var grid = $('#cardsGrid');
  if (!grid) return;
  var skeleton = $('#skeletonGrid');
  var input = $('#searchInput');
  var raw = (input ? input.value : '').toLowerCase().trim();
  var clear = $('#clearSearchBtn');
  if (clear) clear.classList.toggle('hidden', !raw);
  var words = raw.split(/\s+/).filter(function (w) { return w.length > 0; });
  var html = '';
  var count = 0;

  if (isTechMode) {
    html += techFilterBar();
    var points = getTechStations();
    if (selectedTechType === 'favorites') {
      points = points.filter(function (p) { return favorites.indexOf(p.id) !== -1; });
    } else if (selectedTechType !== 'all') {
      points = points.filter(function (p) { return String(p.type || '').toUpperCase() === selectedTechType; });
    }
    points = points.filter(function (p) {
      var hay = [p.name, p.address, p.city, p.desc, p.type].join(' ').toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) !== -1; });
    });
    if (isSortedByDistance && userLocation) {
      points.forEach(function (p) {
        p.distance = (p.lat && p.lon) ? distanceKm(userLocation.lat, userLocation.lon, p.lat, p.lon) : 9999;
      });
      points.sort(function (a, b) { return a.distance - b.distance; });
    }
    points.forEach(function (p) { html += techCardHtml(p, p.distance); count++; });
    if (!count) html += emptyState();
  } else {
    var list = stores.slice();
    if (isSortedByDistance && userLocation) {
      list.forEach(function (s) {
        var c = window.storeCoords ? window.storeCoords[s.tk] : null;
        s.distance = c ? distanceKm(userLocation.lat, userLocation.lon, c.lat, c.lon) : 9999;
      });
      list.sort(function (a, b) { return a.distance - b.distance; });
    }
    list.forEach(function (store) {
      if (!raw && selectedCityFilter !== 'all' && store.city !== selectedCityFilter) return;
      var cleanAddr = cleanAddress(store.address);
      var hay = ['тк ' + store.tk, 'рц ' + store.tk, store.city, cleanAddr, store.brand].join(' ').toLowerCase();
      var ok = words.every(function (w) {
        if (/^\d+$/.test(w)) return store.tk === w || new RegExp('\\b' + w + '\\b').test(cleanAddr.toLowerCase());
        return hay.indexOf(w) !== -1;
      });
      if (!ok) return;
      count++;
      html += storeCardHtml(store, store.distance);
    });
    if (!count) html += emptyState();
  }

  grid.innerHTML = html;
  if (skeleton) skeleton.classList.add('hidden');
}

function emptyState() {
  return '<div class="empty-state" style="grid-column:1/-1"><span class="big">🔍</span>'
    + 'Ничего не найдено.<br>Измените запрос или фильтр по городу.</div>';
}

/* -------------------------------------------------------- Поиск и подсказки -- */
function searchIndex() {
  var idx = [];
  stores.forEach(function (s) {
    var meta = BRAND_META[s.brand] || BRAND_META['ЛЕНТА'];
    idx.push({
      type: 'store', id: s.id, icon: meta.emoji,
      title: meta.label(s) + ' · ' + s.city,
      sub: cleanAddress(s.address),
      hay: ['тк ' + s.tk, 'рц ' + s.tk, s.city, cleanAddress(s.address), s.brand].join(' ').toLowerCase()
    });
  });
  getTechStations().forEach(function (p) {
    idx.push({
      type: 'tech', id: p.id, icon: techIcon(p.type, p.name, p.desc).emoji,
      title: p.name || 'Точка',
      sub: [p.type, p.city, p.address].filter(Boolean).join(' · '),
      hay: [p.name, p.address, p.city, p.desc, p.type].join(' ').toLowerCase()
    });
  });
  return idx;
}

function renderAutocomplete(query) {
  var box = $('#autocompleteList');
  if (!box) return;
  var q = String(query || '').toLowerCase().trim();
  if (q.length < 1) { box.classList.remove('is-open'); box.innerHTML = ''; return; }
  var words = q.split(/\s+/).filter(Boolean);
  var hits = searchIndex().filter(function (item) {
    return words.every(function (w) { return item.hay.indexOf(w) !== -1; });
  }).slice(0, 8);
  if (!hits.length) {
    box.innerHTML = '<div class="ac-empty">Ничего не найдено</div>';
    box.classList.add('is-open');
    return;
  }
  box.innerHTML = hits.map(function (h) {
    return '<div class="ac-item" onclick="applySuggestion(' + jsArg(h.id) + ')">'
      + '<span class="ac-icon">' + h.icon + '</span>'
      + '<span style="flex:1;min-width:0"><span class="ac-title" style="display:block">' + esc(h.title) + '</span>'
      + '<span class="ac-sub" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(h.sub) + '</span></span></div>';
  }).join('');
  box.classList.add('is-open');
}

function applySuggestion(id) {
  var box = $('#autocompleteList');
  if (box) { box.classList.remove('is-open'); box.innerHTML = ''; }
  var isStore = id.indexOf('store_') === 0;
  if (isStore) {
    isTechMode = false;
    selectedCityFilter = 'all';
    var store = stores.filter(function (s) { return s.id === id; })[0];
    var input = $('#searchInput');
    if (store && input) input.value = store.tk;
    buildCitySlider();
    renderCards();
    return;
  }
  isTechMode = true;
  selectedTechType = 'all';
  var input2 = $('#searchInput');
  var point = getTechStations().filter(function (p) { return p.id === id; })[0];
  if (input2) input2.value = point ? (point.name || '') : '';
  buildCitySlider();
  renderCards();
}

function handleSearchInput() {
  var input = $('#searchInput');
  if (!input) return;
  renderAutocomplete(input.value);
  renderCards();
}

function clearSearch() {
  var input = $('#searchInput');
  if (input) input.value = '';
  var box = $('#autocompleteList');
  if (box) { box.classList.remove('is-open'); box.innerHTML = ''; }
  renderCards();
}

/* ---------------------------------------------------- Голосовой поиск -- */
function startVoiceSearch() {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { showToast('Голосовой поиск не поддерживается браузером'); return; }
  try {
    var rec = new SR();
    rec.lang = 'ru-RU';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = function (e) {
      var text = e.results[0][0].transcript;
      var input = $('#searchInput');
      if (input) input.value = text;
      renderAutocomplete(text);
      renderCards();
      showToast('🎤 ' + text);
    };
    rec.onerror = function () { showToast('Не удалось распознать речь'); };
    rec.start();
    showToast('🎤 Говорите…');
  } catch (e) {
    showToast('Голосовой поиск недоступен');
  }
}

/* --------------------------------------------------------- Лента городов -- */
function truckSvg() {
  return '<svg class="truck-svg" viewBox="0 0 64 28" fill="none" aria-hidden="true">'
    + '<rect x="1" y="6" width="32" height="14" rx="2" fill="#e2e8f0" stroke="#334155" stroke-width="1.4"/>'
    + '<path d="M34 9h8l7 6v5H34z" fill="#1e3a8a" stroke="#172554" stroke-width="1.4" stroke-linejoin="round"/>'
    + '<rect x="43" y="10.5" width="5" height="4" rx="1" fill="#bae6fd" stroke="#172554" stroke-width=".9"/>'
    + '<g class="wheel" style="transform-origin:12px 22px"><circle cx="12" cy="22" r="3.6" fill="#1f2937" stroke="#e5e7eb" stroke-width="1.2"/></g>'
    + '<g class="wheel" style="transform-origin:44px 22px"><circle cx="44" cy="22" r="3.6" fill="#1f2937" stroke="#e5e7eb" stroke-width="1.2"/></g>'
    + '</svg>';
}

function buildCitySlider() {
  var slider = $('#citySlider');
  if (!slider) return;
  var counts = {};
  stores.forEach(function (s) { counts[s.city] = (counts[s.city] || 0) + 1; });
  var cities = Object.keys(counts).sort(function (a, b) {
    var ia = CITY_ORDER.indexOf(a), ib = CITY_ORDER.indexOf(b);
    if (ia === -1) ia = 999;
    if (ib === -1) ib = 999;
    if (ia !== ib) return ia - ib;
    return a.localeCompare(b);
  });
  var html = '<button class="truck-chip' + (selectedCityFilter === 'all' ? ' is-active' : '') + '" type="button" data-city="all" onclick="filterByCity(' + jsArg('all') + ')">'
    + truckSvg() + '<span class="truck-city">Все города</span><span class="truck-road">' + stores.length + ' магазинов</span></button>';
  cities.forEach(function (city) {
    var active = selectedCityFilter === city ? ' is-active' : '';
    html += '<button class="truck-chip' + active + '" type="button" data-city="' + esc(city) + '" onclick="filterByCity(' + jsArg(city) + ')">'
      + truckSvg() + '<span class="truck-city">' + esc(city) + '</span><span class="truck-road">' + counts[city] + ' магазинов</span></button>';
  });
  html += '<button class="truck-chip" type="button" data-city="TECH_SUPPORT" onclick="filterByTechSupport()">'
    + truckSvg() + '<span class="truck-city">Техпомощь</span><span class="truck-road">сервисные точки</span></button>';
  html += '<div style="width:70vw;flex:0 0 auto"></div>';
  slider.innerHTML = html;
}

function filterByCity(city) {
  isTechMode = false;
  selectedCityFilter = city;
  clearSearch();
  buildCitySlider();
  var active = document.querySelector('.truck-chip[data-city="' + escapeRegExp(city).replace(/\\/g, '\\\\') + '"]');
  if (active) active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  renderCards();
}

function filterByTechSupport() {
  isTechMode = true;
  selectedTechType = 'all';
  clearSearch();
  buildCitySlider();
  var active = document.querySelector('.truck-chip[data-city="TECH_SUPPORT"]');
  if (active) active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  renderCards();
}

/* -------------------------------------------------------------- Сцена -- */
function seededRandom(seed) {
  var s = seed;
  return function () {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function buildScene() {
  var rnd = seededRandom(20260118);

  var mountains = $('#layerMountains');
  if (mountains) {
    var html = '';
    for (var i = 0; i < 9; i++) {
      var left = (i * 11 + rnd() * 5) + '%';
      var scale = 0.6 + rnd() * 0.7;
      var snow = rnd() > 0.55 ? ' snow' : '';
      html += '<div class="mountain' + snow + '" style="left:' + left + ';transform:scale(' + scale.toFixed(2) + ');transform-origin:bottom center"></div>';
    }
    mountains.innerHTML = html;
  }

  var trees = $('#layerTrees');
  if (trees) {
    var t = '';
    for (var j = 0; j < 26; j++) {
      t += '<div class="tree" style="left:' + (j * 3.8 + rnd() * 2).toFixed(1) + '%;transform:scale(' + (0.55 + rnd() * 0.6).toFixed(2) + ');transform-origin:bottom center"></div>';
    }
    trees.innerHTML = t;
  }

  var signs = $('#layerSigns');
  if (signs) {
    var s = '';
    [60, 40, 60, 20].forEach(function (v, idx) {
      s += '<div class="sign" style="left:' + (12 + idx * 24 + rnd() * 6).toFixed(1) + '%">' + v + '</div>';
    });
    signs.innerHTML = s;
  }

  var stars = $('#skyStars');
  if (stars) {
    var st = '';
    for (var k = 0; k < 70; k++) {
      st += '<span class="star" style="left:' + (rnd() * 100).toFixed(1) + '%;top:' + (rnd() * 62).toFixed(1) + '%;animation-delay:' + (rnd() * 3).toFixed(1) + 's"></span>';
    }
    stars.innerHTML = st;
  }

  var leaves = $('#layerLeaves');
  if (leaves) {
    var l = '';
    for (var m = 0; m < 16; m++) {
      l += '<span class="leaf" style="left:' + (rnd() * 100).toFixed(1) + '%;animation-duration:' + (5 + rnd() * 5).toFixed(1) + 's;animation-delay:' + (rnd() * 5).toFixed(1) + 's"></span>';
    }
    leaves.innerHTML = l;
  }

  var snow = $('#layerSnow');
  if (snow) {
    var sn = '';
    for (var q = 0; q < 34; q++) {
      sn += '<span class="flake" style="left:' + (rnd() * 100).toFixed(1) + '%;animation-duration:' + (4 + rnd() * 5).toFixed(1) + 's;animation-delay:' + (rnd() * 5).toFixed(1) + 's"></span>';
    }
    snow.innerHTML = sn;
  }
}

var scenePhase = 'day';
var scenePhaseIndex = 0;
var PHASES = ['day', 'sunset', 'night'];

function applyScenePhase(phase) {
  scenePhase = phase;
  var day = $('#skyDay'), sunset = $('#skySunset'), night = $('#skyNight');
  var stars = $('#skyStars'), sun = $('#sunBody'), moon = $('#moonBody');
  if (day) day.classList.toggle('is-active', phase === 'day');
  if (sunset) sunset.classList.toggle('is-active', phase === 'sunset');
  if (night) night.classList.toggle('is-active', phase === 'night');
  if (stars) stars.classList.toggle('is-active', phase === 'night');
  if (sun) sun.classList.toggle('is-active', phase === 'day' || phase === 'sunset');
  if (moon) moon.classList.toggle('is-active', phase === 'night');
  var leaves = $('#layerLeaves'), snow = $('#layerSnow');
  var month = new Date().getMonth();
  var winter = (month === 11 || month === 0 || month === 1);
  var autumn = (month === 8 || month === 9);
  if (leaves) leaves.classList.toggle('is-active', autumn);
  if (snow) snow.classList.toggle('is-active', winter);
  updateSeasonIcon();
  updateSkyPosition();
}

function updateSkyPosition() {
  var sun = $('#sunBody'), moon = $('#moonBody');
  var progress = (Date.now() % 120000) / 120000;
  if (scenePhase === 'night') {
    if (moon) { moon.style.left = (10 + progress * 80) + '%'; moon.style.bottom = '42%'; }
    if (sun) { sun.style.left = '-20%'; sun.style.bottom = '-20%'; }
  } else {
    if (sun) {
      sun.style.left = (10 + progress * 80) + '%';
      sun.style.bottom = (scenePhase === 'sunset' ? '4%' : '48%');
    }
    if (moon) { moon.style.left = '-20%'; moon.style.bottom = '-20%'; }
  }
}

function updateSeasonIcon() {
  var icon = $('#seasonIcon');
  if (!icon) return;
  var month = new Date().getMonth();
  if (month === 11 || month === 0 || month === 1) icon.textContent = '❄️';
  else if (month === 2 || month === 3) icon.textContent = '🌸';
  else if (month === 4 || month === 5 || month === 6) icon.textContent = '☀️';
  else if (month === 7 || month === 8) icon.textContent = '🌤';
  else icon.textContent = '🍂';
}

function updateSpeedLimit() {
  var number = $('#speedLimitNumber');
  if (!number) return;
  number.textContent = APP_CONFIG.speedLimit;
}

function startSceneCycle() {
  var hour = new Date().getHours();
  scenePhaseIndex = (hour >= 6 && hour < 17) ? 0 : ((hour >= 17 && hour < 20) ? 1 : 2);
  applyScenePhase(PHASES[scenePhaseIndex]);
  setInterval(function () {
    scenePhaseIndex = (scenePhaseIndex + 1) % PHASES.length;
    applyScenePhase(PHASES[scenePhaseIndex]);
  }, 60000);
  setInterval(updateSkyPosition, 3000);
}

/* -------------------------------------------------------- Параллакс сцены -- */
function updateParallax() {
  var y = window.scrollY || 0;
  var mountains = $('#layerMountains'), trees = $('#layerTrees'), signs = $('#layerSigns'), road = $('#layerRoad');
  if (mountains) mountains.style.transform = 'translateY(' + (y * 0.06).toFixed(1) + 'px)';
  if (trees) trees.style.transform = 'translateY(' + (y * 0.12).toFixed(1) + 'px)';
  if (signs) signs.style.transform = 'translateY(' + (y * 0.2).toFixed(1) + 'px)';
  if (road) road.style.transform = 'translateY(' + (y * 0.28).toFixed(1) + 'px)';
}

/* ------------------------------------------------------------- Истории -- */
var storyTimer = null;
var storyStopped = false;

function playStory() {
  var stories = window.stories || [];
  if (!stories.length) return;
  var story = stories[Math.floor(Math.random() * stories.length)];
  var lines = story.dialogues || [];
  var index = 0;
  storyStopped = false;
  var disco = $('#discoBall');
  if (disco) disco.classList.add('is-on');

  function next() {
    if (storyStopped) return;
    if (index >= lines.length) {
      clearBubbles();
      if (disco) disco.classList.remove('is-on');
      storyTimer = setTimeout(function () { playStory(); }, 9000);
      return;
    }
    var line = lines[index++];
    showBubble(line);
    storyTimer = setTimeout(next, Math.max(1800, line.time || 2600));
  }
  next();
}

function showBubble(line) {
  var actor = line.actor || 'mech';
  var map = { sveta: '#bubbleSveta', marina: '#bubbleMarina', mech: '#bubbleMech' };
  clearBubbles();
  var node = $(map[actor] || '#bubbleMech');
  if (node) {
    node.textContent = line.text || '';
    node.classList.add('is-on');
  }
  ['svetaBody', 'marinaBody', 'mechBody'].forEach(function (id) {
    var body = document.getElementById(id);
    if (body) body.classList.remove('anim-wave', 'anim-bounce', 'anim-laugh', 'anim-shake');
  });
  var target = { sveta: 'svetaBody', marina: 'marinaBody', mech: 'mechBody' }[actor];
  var body = document.getElementById(target);
  if (body && line.action) {
    var cls = { shake: 'anim-shake', laughing: 'anim-laugh', bounce: 'anim-bounce', wave: 'anim-wave' }[line.action];
    if (cls) body.classList.add(cls);
  }
}

function clearBubbles() {
  ['bubbleSveta', 'bubbleMarina', 'bubbleMech'].forEach(function (id) {
    var node = document.getElementById(id);
    if (node) node.classList.remove('is-on');
  });
}

function abortStory() {
  storyStopped = true;
  clearTimeout(storyTimer);
  clearBubbles();
  var disco = $('#discoBall');
  if (disco) disco.classList.remove('is-on');
}

/* ----------------------------------------------- Контакты и инструкции -- */
function renderContacts() {
  var list = $('#contactsList');
  if (!list) return;
  list.innerHTML = APP_CONFIG.contacts.map(function (c) {
    return '<a class="contact-item" href="tel:' + esc(String(c.phone).replace(/[^0-9+]/g, '')) + '">'
      + '<span class="contact-avatar">' + c.emoji + '</span>'
      + '<span class="contact-info"><b>' + esc(c.name) + '</b><small>' + esc(c.role) + '</small></span>'
      + '<span class="contact-call"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012 4.2 2 2 0 014 2h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L8.1 9.9a16 16 0 006 6l1.3-1.1a2 2 0 012.1-.5c.9.3 1.8.6 2.8.7a2 2 0 011.7 2z"/></svg></span>'
      + '</a>';
  }).join('');
}

function renderInstructions() {
  var monetka = $('#monetkaBody');
  if (monetka) {
    monetka.innerHTML = APP_CONFIG.monetka.map(function (n) {
      return '<div class="note ' + n.type + '"><h4>' + n.title + '</h4>' + n.html + '</div>';
    }).join('');
  }
  var mech = $('#mechanicBody');
  if (mech) {
    mech.innerHTML = APP_CONFIG.mechanic.map(function (n) {
      return '<div class="note ' + n.type + '"><h4>' + n.title + '</h4>' + n.html + '</div>';
    }).join('');
  }
}
