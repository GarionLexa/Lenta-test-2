/* =========================================================================
   ЛЕНТА · Логистика — приближение к ТК: геолокация, уведомления, отметки
   ========================================================================= */

var proximityState = {
  enabled: false,
  radius: 300,
  watchId: null,
  position: null,
  notified: {},
  snoozed: {},
  nearest: null
};

var ARRIVE_RADIUS = 120;   // м — с этого расстояния считаем, что водитель у магазина
var SNOOZE_MS = 15 * 60 * 1000;

/* ----------------------------------------------------------- Настройки -- */
function loadProximitySettings() {
  var s = lsGetJson('lenta_proximity', {}) || {};
  proximityState.radius = s.radius || 300;
  proximityState.enabled = !!s.enabled;
  proximityState.notified = s.notified || {};
  proximityState.snoozed = s.snoozed || {};
  return s;
}
function saveProximitySettings() {
  lsSetJson('lenta_proximity', {
    enabled: proximityState.enabled,
    radius: proximityState.radius,
    notified: proximityState.notified,
    snoozed: proximityState.snoozed
  });
}
function pruneProximityState() {
  var day = todayStr();
  Object.keys(proximityState.notified).forEach(function (key) {
    if (proximityState.notified[key].day !== day) delete proximityState.notified[key];
  });
  var now = Date.now();
  Object.keys(proximityState.snoozed).forEach(function (key) {
    if (now - proximityState.snoozed[key] > SNOOZE_MS) delete proximityState.snoozed[key];
  });
}

/* ------------------------------------------------------- Права/разрешения -- */
function notificationState() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
}
function requestNotificationPermission() {
  if (!('Notification' in window)) return Promise.resolve('unsupported');
  if (Notification.permission === 'granted') return Promise.resolve('granted');
  if (Notification.permission === 'denied') return Promise.resolve('denied');
  try {
    return Promise.resolve(Notification.requestPermission());
  } catch (e) {
    return Promise.resolve('denied');
  }
}
function vibrate(pattern) {
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
}

/* ------------------------------------------------------ Отметка прибытия -- */
function isVisitedToday(tk, dateStr) {
  var date = dateStr || todayStr();
  var list = myShifts[date] || [];
  return list.some(function (s) { return s.kind === 'visited' && s.tk === tk; });
}

function markArrival(tk, silent) {
  var store = stores.filter(function (s) { return s.tk === tk; })[0];
  if (!store) { showToast('Магазин не найден'); return false; }
  var date = todayStr();
  if (!myShifts[date]) myShifts[date] = [];
  if (isVisitedToday(tk)) {
    if (!silent) showToast('✅ ТК ' + tk + ' уже отмечен');
    return false;
  }
  var time = new Date();
  var hh = String(time.getHours()).padStart(2, '0');
  var mm = String(time.getMinutes()).padStart(2, '0');
  myShifts[date].push({
    id: 'visit_' + Date.now(),
    kind: 'visited',
    tk: tk,
    emoji: '✅',
    type: 'ПОСЕЩЕН',
    title: 'ТК ' + tk,
    subtitle: cleanAddress(store.address) + ' · ' + store.city,
    address: store.address,
    time: hh + ':' + mm
  });
  saveShifts();
  renderCalendar();
  showDayShifts(date);
  renderCards();
  proximityState.notified[tk] = { day: date, ts: Date.now() };
  saveProximitySettings();
  vibrate([60, 40, 60]);
  if (!silent) {
    showToast('✅ ТК ' + tk + ' — прибытие отмечено');
    playEngineSound(70);
  }
  return true;
}

/* ------------------------------------------------------- Отслеживание -- */
function startProximity(silent) {
  if (!('geolocation' in navigator)) { showToast('Геолокация не поддерживается'); return; }
  if (proximityState.watchId !== null) return;
  proximityState.enabled = true;
  saveProximitySettings();
  proximityState.watchId = navigator.geolocation.watchPosition(
    onGeoPosition,
    onGeoError,
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
  );
  updateProximityUi();
  if (!silent) showToast('📍 Слежение за ближайшими ТК включено');
}

function stopProximity(silent) {
  if (proximityState.watchId !== null) {
    try { navigator.geolocation.clearWatch(proximityState.watchId); } catch (e) {}
    proximityState.watchId = null;
  }
  proximityState.enabled = false;
  proximityState.position = null;
  proximityState.nearest = null;
  saveProximitySettings();
  updateProximityUi();
  if (!silent) showToast('Слежение выключено');
}

function onGeoError(err) {
  var text = err && err.code === 1
    ? 'Доступ к геолокации запрещён'
    : (err && err.code === 3 ? 'Не удалось определить местоположение' : 'Ошибка геолокации');
  showToast(text);
  if (err && err.code === 1) {
    stopProximity(true);
    updateProximityUi();
  }
}

function onGeoPosition(pos) {
  proximityState.position = { lat: pos.coords.latitude, lon: pos.coords.longitude };
  var nearby = findNearbyStores(proximityState.position);
  proximityState.nearest = nearby.length ? nearby[0] : null;
  updateProximityUi();
  renderNearbyList();
  maybeNotifyProximity(nearby);
}

/* Список ТК и сервисных точек с расстоянием, отсортированный по близости */
function findNearbyStores(position) {
  if (!position) return [];
  var result = [];
  stores.forEach(function (store) {
    var c = (window.storeCoords || {})[store.tk];
    if (!c) return;
    var d = distanceKm(position.lat, position.lon, c.lat, c.lon) * 1000;   // в метрах
    result.push({
      kind: 'store',
      id: store.tk,
      tk: store.tk,
      name: 'ТК ' + store.tk,
      address: cleanAddress(store.address),
      city: store.city,
      lat: c.lat, lon: c.lon,
      distance: d
    });
  });
  getTechStations().forEach(function (point) {
    if (!point.lat || !point.lon) return;
    var d = distanceKm(position.lat, position.lon, point.lat, point.lon) * 1000;   // в метрах
    result.push({
      kind: 'tech',
      id: point.id,
      tk: '',
      name: point.name || 'Точка',
      address: point.address || '',
      city: point.city || '',
      type: point.type || 'СЕРВИС',
      lat: point.lat, lon: point.lon,
      distance: d
    });
  });
  result.sort(function (a, b) { return a.distance - b.distance; });
  return result;
}

function maybeNotifyProximity(nearby) {
  if (!proximityState.enabled) return;
  pruneProximityState();
  var store = nearby.filter(function (n) { return n.kind === 'store'; })[0];
  if (!store) return;
  if (store.distance > proximityState.radius) return;
  if (isVisitedToday(store.tk)) return;
  if (proximityState.notified[store.tk]) return;
  if (proximityState.snoozed[store.tk]) return;
  proximityState.notified[store.tk] = { day: todayStr(), ts: Date.now() };
  saveProximitySettings();
  showProximityNotification(store);
}

function showProximityNotification(store) {
  var meters = Math.round(store.distance);
  var title = 'Подъезд к ' + store.name;
  var body = store.address + ' — осталось ' + meters + ' м';
  var options = {
    body: body,
    icon: 'assets/icon-192.png',
    badge: 'assets/icon-192.png',
    tag: 'proximity-' + store.tk,
    renotify: true,
    requireInteraction: true,
    vibrate: [80, 40, 80],
    data: { type: 'proximity', tk: store.tk, name: store.name },
    actions: [
      { action: 'arrive', title: '✅ Отметить прибытие' },
      { action: 'snooze', title: '⏰ Позже' }
    ]
  };
  var shown = false;
  if (navigator.serviceWorker && navigator.serviceWorker.ready) {
    navigator.serviceWorker.ready.then(function (reg) {
      if (reg && reg.showNotification) {
        return reg.showNotification(title, options).then(function () { shown = true; });
      }
      return null;
    }).catch(function () { shown = false; }).then(function () {
      if (!shown) fallbackNotification(title, options);
    });
  } else {
    fallbackNotification(title, options);
  }
  showToast('📍 ' + title + ' — ' + meters + ' м · нажмите, чтобы открыть', function () { openProximityModal(); });
  vibrate(60);
}

function fallbackNotification(title, options) {
  try {
    var n = new Notification(title, {
      body: options.body,
      icon: options.icon,
      tag: options.tag,
      requireInteraction: true
    });
    n.onclick = function () {
      window.focus();
      if (options.data && options.data.tk) markArrival(options.data.tk);
      n.close();
    };
  } catch (e) {}
}

function snoozeProximity(tk) {
  proximityState.snoozed[tk] = Date.now();
  delete proximityState.notified[tk];
  saveProximitySettings();
  showToast('⏰ Напомним позже');
}

/* -------------------------------------------------------------- Интерфейс -- */
function updateProximityUi() {
  var btn = $('#proximityBtn');
  if (btn) btn.classList.toggle('is-active', proximityState.enabled);
  var dot = $('#proximityDot');
  if (dot) dot.classList.toggle('hidden', !proximityState.enabled);
  var toggleBtn = $('#proximityToggle');
  if (toggleBtn) {
    toggleBtn.textContent = proximityState.enabled ? '⏸ Выключить слежение' : '▶ Включить слежение';
    toggleBtn.classList.toggle('btn-danger', proximityState.enabled);
    toggleBtn.classList.toggle('btn-emerald', !proximityState.enabled);
  }
  $$('#radiusChips .chip').forEach(function (chip) {
    chip.classList.toggle('is-on', parseInt(chip.getAttribute('data-radius'), 10) === proximityState.radius);
  });
  var permBtn = $('#notifyPermBtn');
  var perm = notificationState();
  if (permBtn) {
    if (perm === 'granted') { permBtn.textContent = '🔔 Уведомления разрешены'; permBtn.disabled = true; }
    else if (perm === 'denied') { permBtn.textContent = '🚫 Уведомления заблокированы'; permBtn.disabled = true; }
    else { permBtn.textContent = '🔔 Разрешить уведомления'; permBtn.disabled = false; }
  }
  var status = $('#proximityStatus');
  if (status) {
    var nearest = proximityState.nearest;
    var parts = [];
    parts.push(proximityState.enabled ? 'Слежение <b>включено</b>' : 'Слежение <b>выключено</b>');
    parts.push('радиус ' + proximityState.radius + ' м');
    if (nearest) parts.push('ближайший: <b>' + nearest.name + '</b> — ' + Math.round(nearest.distance) + ' м');
    else if (proximityState.enabled) parts.push('определяем местоположение…');
    status.innerHTML = parts.join(' · ');
  }
  var bar = $('#proximityBar');
  if (bar) {
    var show = proximityState.enabled && proximityState.nearest;
    bar.classList.toggle('hidden', !show);
    if (show) {
      var visited = isVisitedToday(proximityState.nearest.tk);
      var near = !visited && proximityState.nearest.kind === 'store' && proximityState.nearest.distance <= proximityState.radius;
      bar.classList.toggle('is-near', near);
      bar.innerHTML = '📍 <b>' + proximityState.nearest.name + '</b> — ' + Math.round(proximityState.nearest.distance) + ' м'
        + ' <span class="text-soft">· ' + (visited ? 'прибытие отмечено' : 'в радиусе ' + proximityState.radius + ' м') + '</span>'
        + (visited ? '' : '<button class="btn btn-emerald" type="button" style="margin-left:auto;padding:6px 10px;font-size:11px" onclick="markArrival(' + jsArg(proximityState.nearest.tk) + ')">✅ Отметить прибытие</button>');
    }
  }
}

function renderNearbyList() {
  var list = $('#nearbyList');
  if (!list) return;
  if (!proximityState.position) {
    list.innerHTML = '<div class="empty-state"><span class="big">📍</span>Включите слежение, чтобы увидеть ближайшие ТК</div>';
    return;
  }
  var nearby = findNearbyStores(proximityState.position).slice(0, 12);
  if (!nearby.length) {
    list.innerHTML = '<div class="empty-state"><span class="big">🗺️</span>Не удалось определить ближайшие точки</div>';
    return;
  }
  list.innerHTML = nearby.map(function (n) {
    var inside = n.distance <= proximityState.radius;
    var visited = n.kind === 'store' && isVisitedToday(n.tk);
    var emoji = n.kind === 'store' ? '🏬' : (n.type === 'КАФЕ' ? '☕' : (n.type === 'СТОЯНКА' ? '🅿️' : (n.type === 'ШИНОМОНТАЖ' ? '🛞' : (n.type === 'АВТОМОЙКА' ? '🚿' : '🔧'))));
    var distClass = inside ? 'card-dist' : 'text-soft';
    return '<div class="picker-item">'
      + '<span class="ac-icon">' + emoji + '</span>'
      + '<span style="flex:1;min-width:0"><b>' + esc(n.name) + (visited ? ' ✅' : '') + '</b>'
      + '<small>' + esc(n.address || n.city || '') + '</small></span>'
      + '<span class="' + distClass + ' fs-11 fw-7">' + (n.distance < 1000 ? Math.round(n.distance) + ' м' : (n.distance / 1000).toFixed(1) + ' км') + '</span>'
      + (n.kind === 'store'
        ? '<button class="btn btn-ghost" style="padding:6px 8px;font-size:10px" type="button" onclick="markArrival(' + jsArg(n.tk) + ')">✅</button>'
        : '')
      + '</div>';
  }).join('');
}

/* ----------------------------------------------------------- Инициализация -- */
function initProximity() {
  loadProximitySettings();

  var btn = $('#proximityBtn');
  if (btn) btn.onclick = openProximityModal;

  var toggleBtn = $('#proximityToggle');
  if (toggleBtn) {
    toggleBtn.onclick = function () {
      if (proximityState.enabled) stopProximity();
      else {
        requestNotificationPermission();
        startProximity();
      }
    };
  }

  var permBtn = $('#notifyPermBtn');
  if (permBtn) {
    permBtn.onclick = function () {
      requestNotificationPermission().then(function () {
        updateProximityUi();
        if (notificationState() === 'granted') showToast('🔔 Уведомления разрешены');
        else showToast('Разрешение не выдано');
      });
    };
  }

  var testBtn = $('#testNotifyBtn');
  if (testBtn) {
    testBtn.onclick = function () {
      requestNotificationPermission().then(function (perm) {
        if (perm !== 'granted') { showToast('Сначала разрешите уведомления'); return; }
        var options = {
          body: 'Так выглядит уведомление о приближении к ТК. Нажмите «Отметить прибытие».',
          icon: 'assets/icon-192.png',
          tag: 'test-notification',
          data: { type: 'test' },
          actions: [{ action: 'arrive', title: '✅ Отметить прибытие' }]
        };
        if (navigator.serviceWorker && navigator.serviceWorker.ready) {
          navigator.serviceWorker.ready.then(function (reg) {
            if (reg && reg.showNotification) reg.showNotification('📍 Подъезд к ТК 227', options);
          });
        } else {
          fallbackNotification('📍 Подъезд к ТК 227', options);
        }
      });
    };
  }

  $$('#radiusChips .chip').forEach(function (chip) {
    chip.onclick = function () {
      proximityState.radius = parseInt(chip.getAttribute('data-radius'), 10);
      saveProximitySettings();
      updateProximityUi();
      renderNearbyList();
    };
  });

  var markBtn = $('#markArrivedBtn');
  if (markBtn) {
    markBtn.onclick = function () {
      if (!proximityState.nearest || proximityState.nearest.kind !== 'store') {
        showToast('Рядом нет ТК');
        return;
      }
      if (markArrival(proximityState.nearest.tk)) closeModal('proximityModal');
    };
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', function (event) {
      var data = event.data || {};
      if (data.type === 'ARRIVE' && data.tk) markArrival(data.tk);
      if (data.type === 'SNOOZE' && data.tk) snoozeProximity(data.tk);
    });
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && proximityState.enabled && proximityState.watchId === null) startProximity(true);
  });

  if (proximityState.enabled) startProximity(true);
  setInterval(function () {
    if (proximityState.enabled && proximityState.watchId === null) startProximity(true);
  }, 30000);
  updateProximityUi();
  renderNearbyList();
  handleArriveFromUrl();
}

function openProximityModal() {
  renderNearbyList();
  updateProximityUi();
  openModal('proximityModal');
}

/* Открытие из ссылки/уведомления: ?arrive=ТК */
function handleArriveFromUrl() {
  var params = new URLSearchParams(window.location.search);
  var tk = params.get('arrive');
  if (!tk) return;
  if (markArrival(tk)) openCalendarModal();
  history.replaceState({}, document.title, window.location.pathname);
}
