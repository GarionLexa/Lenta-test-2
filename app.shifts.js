/* =========================================================================
   ЛЕНТА · Логистика — смены, календарь, импорт/экспорт
   ========================================================================= */

var myShifts = lsGetJson('lenta_shifts_v1', {}) || {};
var MONTH_NAMES = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
var calYear, calMonth, selectedDate;
var pendingShift = null;

function saveShifts() {
  lsSetJson('lenta_shifts_v1', myShifts);
}

/* ------------------------------------------------------------ Календарь -- */
function initCalendar() {
  var now = new Date();
  calYear = now.getFullYear();
  calMonth = now.getMonth();
  selectedDate = todayStr();
}

function renderCalendar() {
  var title = $('#calendarMonthYear');
  if (title) title.textContent = MONTH_NAMES[calMonth] + ' ' + calYear;
  var grid = $('#calendarGrid');
  if (!grid) return;
  var firstDay = new Date(calYear, calMonth, 1).getDay();
  var daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  var startDay = firstDay - 1;
  if (startDay === -1) startDay = 6;

  var html = '';
  for (var i = 0; i < startDay; i++) html += '<div class="cal-cell is-empty"></div>';

  var today = todayStr();
  for (var day = 1; day <= daysInMonth; day++) {
    var dateStr = calYear + '-' + String(calMonth + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
    var list = myShifts[dateStr] || [];
    var hasShift = list.length > 0;
    var classes = 'cal-cell';
    if (hasShift) classes += ' has-shift';
    if (dateStr === today) classes += ' is-today';
    if (dateStr === selectedDate) classes += ' is-selected';
    var dot = '';
    if (hasShift) {
      var hasVisited = list.some(function (s) { return s.kind === 'visited'; });
      var hasTask = list.some(function (s) { return s.kind === 'task' || s.kind === 'tech'; });
      dot = '<span class="dot">' + (hasVisited ? '✅' : (hasTask ? '🛠️' : '🚛')) + '</span>';
    }
    html += '<div class="' + classes + '" role="button" tabindex="0" onclick="selectDate(' + jsArg(dateStr) + ')">' + day + dot + '</div>';
  }
  var total = startDay + daysInMonth;
  for (var j = total; j < 42; j++) html += '<div class="cal-cell is-empty"></div>';
  grid.innerHTML = html;
}

function selectDate(dateStr) {
  selectedDate = dateStr;
  playTickSound();
  renderCalendar();
  showDayShifts(dateStr);
}

function shiftDateLabel(dateStr) {
  var parts = dateStr.split('-');
  var date = new Date(+parts[0], +parts[1] - 1, +parts[2]);
  return date.getDate() + ' ' + MONTH_NAMES[date.getMonth()].toLowerCase() + ' ' + date.getFullYear();
}

function showDayShifts(dateStr) {
  var title = $('#selectedDayTitle');
  var count = $('#selectedDayCount');
  var list = $('#selectedDayShifts');
  if (!title || !list) return;
  var shiftsForDay = myShifts[dateStr] || [];
  title.textContent = shiftDateLabel(dateStr);
  if (count) count.textContent = shiftsForDay.length
    ? shiftsForDay.length + ' ' + plural(shiftsForDay.length, 'точка', 'точки', 'точек')
    : 'В этот день смен нет';
  if (!shiftsForDay.length) {
    list.innerHTML = '<div class="empty-state"><span class="big">🗓️</span>В этот день смен нет.<br>Добавьте магазин, сервис или точку.</div>';
    return;
  }
  list.innerHTML = shiftsForDay.map(function (s) {
    return '<div class="shift-item">'
      + '<span class="shift-emoji">' + (s.emoji || '📍') + '</span>'
      + '<span class="shift-info"><b>' + esc(s.title) + '</b><small>' + esc(s.subtitle || '') + '</small></span>'
      + (s.time ? '<span class="shift-time">' + esc(s.time) + '</span>' : '')
      + '<button class="shift-del" type="button" onclick="deleteShift(' + jsArg(dateStr) + ', ' + jsArg(s.id) + ')" title="Удалить">🗑️</button>'
      + '</div>';
  }).join('');
}

function addShift(shift) {
  var date = selectedDate;
  if (!myShifts[date]) myShifts[date] = [];
  myShifts[date].push(shift);
  saveShifts();
  renderCalendar();
  showDayShifts(date);
}

function deleteShift(dateStr, shiftId) {
  if (!myShifts[dateStr]) return;
  myShifts[dateStr] = myShifts[dateStr].filter(function (s) { return s.id !== shiftId; });
  if (!myShifts[dateStr].length) delete myShifts[dateStr];
  saveShifts();
  renderCalendar();
  showDayShifts(dateStr);
  showToast('Точка удалена');
  playTickSound();
}

function openCalendarModal() {
  initCalendar();
  renderCalendar();
  showDayShifts(selectedDate);
  openModal('calendarModal');
}

function shiftCalendarPrev() {
  calMonth--;
  if (calMonth < 0) { calMonth = 11; calYear--; }
  renderCalendar();
}
function shiftCalendarNext() {
  calMonth++;
  if (calMonth > 11) { calMonth = 0; calYear++; }
  renderCalendar();
}

/* ----------------------------------------------------- Выбор магазина -- */
function openStorePicker() {
  renderStorePicker('');
  openModal('storePickerModal');
  setTimeout(function () { var input = $('#pickerSearch'); if (input) input.focus(); }, 120);
}

function renderStorePicker(query) {
  var list = $('#pickerStoreList');
  if (!list) return;
  var q = String(query || '').toLowerCase().trim();
  var words = q.split(/\s+/).filter(Boolean);
  var found = stores.filter(function (s) {
    var hay = [s.tk, s.city, cleanAddress(s.address), s.brand].join(' ').toLowerCase();
    return words.every(function (w) { return hay.indexOf(w) !== -1; });
  }).slice(0, 200);
  if (!found.length) {
    list.innerHTML = '<div class="empty-state"><span class="big">🔍</span>Магазины не найдены</div>';
    return;
  }
  list.innerHTML = found.map(function (s) {
    var meta = BRAND_META[s.brand] || BRAND_META['ЛЕНТА'];
    return '<div class="picker-item" onclick="pickStore(' + jsArg(s.id) + ')">'
      + '<span class="ac-icon">' + meta.emoji + '</span>'
      + '<span style="flex:1;min-width:0"><b>' + esc(meta.label(s)) + ' · ' + esc(s.city) + '</b>'
      + '<small>' + esc(cleanAddress(s.address)) + '</small></span></div>';
  }).join('');
}

function pickStore(storeId) {
  var store = stores.filter(function (s) { return s.id === storeId; })[0];
  if (!store) return;
  var meta = BRAND_META[store.brand] || BRAND_META['ЛЕНТА'];
  pendingShift = {
    kind: 'store',
    emoji: meta.emoji,
    type: store.brand,
    title: meta.label(store),
    subtitle: cleanAddress(store.address) + ' · ' + store.city,
    address: store.address,
    tk: store.tk
  };
  closeModal('storePickerModal');
  openTimePicker();
}

/* ------------------------------------------------------- Выбор сервиса -- */
function openTechPicker() {
  renderTechPicker('');
  openModal('techPickerModal');
  setTimeout(function () { var input = $('#techPickerSearch'); if (input) input.focus(); }, 120);
}

function renderTechPicker(query) {
  var list = $('#techPickerList');
  if (!list) return;
  var q = String(query || '').toLowerCase().trim();
  var words = q.split(/\s+/).filter(Boolean);
  var found = getTechStations().filter(function (p) {
    var hay = [p.name, p.address, p.city, p.type, p.desc].join(' ').toLowerCase();
    return words.every(function (w) { return hay.indexOf(w) !== -1; });
  });
  if (!found.length) {
    list.innerHTML = '<div class="empty-state"><span class="big">🔍</span>Сервисные точки не найдены</div>';
    return;
  }
  list.innerHTML = found.map(function (p) {
    var icon = techIcon(p.type, p.name, p.desc);
    return '<div class="picker-item" onclick="pickTech(' + jsArg(p.id) + ')">'
      + '<span class="ac-icon">' + icon.emoji + '</span>'
      + '<span style="flex:1;min-width:0"><b>' + esc(p.name || 'Точка') + '</b>'
      + '<small>' + esc([p.type, p.city, p.address].filter(Boolean).join(' · ')) + '</small></span></div>';
  }).join('');
}

function pickTech(pointId) {
  var point = getTechStations().filter(function (p) { return p.id === pointId; })[0];
  if (!point) return;
  var icon = techIcon(point.type, point.name, point.desc);
  pendingShift = {
    kind: 'tech',
    emoji: icon.emoji,
    type: point.type || 'СЕРВИС',
    title: point.name || 'Сервисная точка',
    subtitle: [point.city, point.address].filter(Boolean).join(' · '),
    address: point.address
  };
  closeModal('techPickerModal');
  openTimePicker();
}

/* -------------------------------------------------------- Выбор времени -- */
function openTimePicker() {
  var input = $('#modalTimeInput');
  if (input) { input.value = ''; input.placeholder = '08:00 или 08:00-16:00'; }
  openModal('timePickerModal');
  setTimeout(function () { if (input) input.focus(); }, 120);
}

function confirmTime() {
  var input = $('#modalTimeInput');
  var value = input ? input.value.trim() : '';
  if (value && !/^\d{1,2}:\d{2}(\s*-\s*\d{1,2}:\d{2})?$/.test(value)) {
    showToast('Формат времени: 08:00 или 08:00-16:00');
    return;
  }
  if (!pendingShift) { closeModal('timePickerModal'); return; }
  addShift({
    id: 'shift_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    kind: pendingShift.kind,
    emoji: pendingShift.emoji,
    type: pendingShift.type,
    title: pendingShift.title,
    subtitle: pendingShift.subtitle,
    address: pendingShift.address,
    time: value || '—'
  });
  pendingShift = null;
  closeModal('timePickerModal');
  showToast('✅ Точка добавлена в смену');
  playTickSound();
}

/* ------------------------------------------------- Произвольная точка -- */
function openCustomTaskModal() {
  ['customTaskName', 'customTaskAddress', 'customTaskDesc', 'customTaskTime'].forEach(function (id) {
    var node = document.getElementById(id);
    if (node) node.value = '';
  });
  openModal('customTaskModal');
  setTimeout(function () { var node = $('#customTaskName'); if (node) node.focus(); }, 120);
}

function saveCustomTask() {
  var name = ($('#customTaskName').value || '').trim();
  var address = ($('#customTaskAddress').value || '').trim();
  var desc = ($('#customTaskDesc').value || '').trim();
  var time = ($('#customTaskTime').value || '').trim();
  if (!name) { showToast('Укажите название точки'); return; }
  addShift({
    id: 'shift_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    kind: 'task',
    emoji: '📍',
    type: 'ЗАДАЧА',
    title: name,
    subtitle: desc || address || 'Произвольная точка',
    address: address,
    time: time || '—'
  });
  closeModal('customTaskModal');
  showToast('✅ Точка добавлена в смену');
}

/* ------------------------------------------- Своя сервисная точка -- */
var newTechType = 'ШИНОМОНТАЖ';

function openAddTechModal() {
  newTechType = 'ШИНОМОНТАЖ';
  $$('#newTechType .chip').forEach(function (chip) {
    chip.classList.toggle('is-on', chip.getAttribute('data-type') === newTechType);
  });
  ['newTechName', 'newTechAddress', 'newTechCity', 'newTechDesc', 'newTechPhone', 'newTechCoords'].forEach(function (id) {
    var node = document.getElementById(id);
    if (node) node.value = '';
  });
  openModal('addTechModal');
  setTimeout(function () { var node = $('#newTechName'); if (node) node.focus(); }, 120);
}

function saveCustomTech() {
  var name = ($('#newTechName').value || '').trim();
  var address = ($('#newTechAddress').value || '').trim();
  var city = ($('#newTechCity').value || '').trim();
  var desc = ($('#newTechDesc').value || '').trim();
  var phone = ($('#newTechPhone').value || '').trim();
  var coords = ($('#newTechCoords').value || '').trim();
  if (!name) { showToast('Укажите название точки'); return; }
  var lat = null, lon = null;
  var parts = coords.split(',');
  if (parts.length === 2) {
    lat = parseFloat(parts[0].trim());
    lon = parseFloat(parts[1].trim());
    if (isNaN(lat) || isNaN(lon)) { lat = null; lon = null; }
  }
  var point = {
    id: 'custom_' + Date.now(),
    custom: true,
    type: newTechType,
    name: name,
    address: address,
    city: city,
    desc: desc,
    phone: phone,
    lat: lat,
    lon: lon,
    is24_7: false,
    start: '09:00',
    end: '18:00'
  };
  customTechPoints.push(point);
  lsSetJson('lenta_custom_tech', customTechPoints);
  closeModal('addTechModal');
  isTechMode = true;
  selectedTechType = 'all';
  renderCards();
  showToast('✅ Точка сохранена');
}

function deleteCustomTech(id) {
  customTechPoints = customTechPoints.filter(function (p) { return p.id !== id; });
  lsSetJson('lenta_custom_tech', customTechPoints);
  renderCards();
  showToast('Точка удалена');
}

/* ------------------------------------------------------------- Отчёт -- */
function buildReport() {
  var lines = [];
  lines.push('ЛЕНТА · Логистика — отчёт по сменам');
  lines.push('Сформирован: ' + new Date().toLocaleString('ru-RU'));
  lines.push('Визитов за сессию: ' + visitCount);
  lines.push('');
  var dates = Object.keys(myShifts).sort();
  if (!dates.length) {
    lines.push('Смен пока нет.');
    return lines.join('\n');
  }
  var monthKey = calYear + '-' + String(calMonth + 1).padStart(2, '0');
  var monthDates = dates.filter(function (d) { return d.indexOf(monthKey) === 0; });
  var list = monthDates.length ? monthDates : dates;
  lines.push('=== ' + MONTH_NAMES[calMonth] + ' ' + calYear + ' ===');
  list.forEach(function (dateStr) {
    lines.push('');
    lines.push('■ ' + shiftDateLabel(dateStr));
    (myShifts[dateStr] || []).forEach(function (s) {
      var mark = s.kind === 'visited' ? 'посещён' : '';
      lines.push('   ' + (s.emoji || '•') + ' ' + s.title + ' — ' + (s.time || '') + (mark ? ' (' + mark + ')' : '') + (s.subtitle ? ' · ' + s.subtitle : ''));
    });
  });
  lines.push('');
  lines.push('Всего дней со сменами: ' + dates.length);
  return lines.join('\n');
}

function openReportModal() {
  var box = $('#reportText');
  if (box) box.value = buildReport();
  openModal('reportModal');
}

function copyReport() {
  var box = $('#reportText');
  if (!box) return;
  var text = box.value;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () {
      showToast('📋 Отчёт скопирован');
    }, function () {
      box.removeAttribute('readonly');
      box.select();
      showToast('Выделите и скопируйте текст');
    });
  } else {
    box.removeAttribute('readonly');
    box.select();
    showToast('Выделите и скопируйте текст');
  }
}

function downloadReport() {
  var box = $('#reportText');
  if (!box) return;
  downloadFile('otchet-smeny.txt', box.value, 'text/plain;charset=utf-8');
  showToast('⬇ Файл отчёта сохранён');
}

/* --------------------------------------------------- Импорт / экспорт -- */
function downloadFile(name, content, mime) {
  var blob = new Blob([content], { type: mime || 'application/json' });
  var url = URL.createObjectURL(blob);
  var link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

function exportBackup() {
  var payload = {
    app: 'lenta-logistics',
    version: 1,
    exportedAt: new Date().toISOString(),
    shifts: myShifts,
    favorites: favorites,
    visits: visitCount,
    customTech: customTechPoints,
    theme: currentTheme(),
    textSize: parseInt(lsGet('lenta_text_size') || '0', 10)
  };
  var stamp = todayStr();
  downloadFile('lenta-backup-' + stamp + '.json', JSON.stringify(payload, null, 2));
  showToast('💾 Бэкап сохранён');
}

var importedPayload = null;

function handleBackupFile(file) {
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function (e) {
    try {
      var data = JSON.parse(e.target.result);
      if (!data || typeof data !== 'object') throw new Error('bad');
      importedPayload = data;
      openModal('importConfirmModal');
    } catch (err) {
      showToast('Не удалось прочитать файл');
    }
  };
  reader.readAsText(file);
}

function applyImport(mode) {
  if (!importedPayload) return;
  var data = importedPayload;
  if (mode === 'replace') {
    myShifts = data.shifts || {};
    favorites = Array.isArray(data.favorites) ? data.favorites : [];
    customTechPoints = Array.isArray(data.customTech) ? data.customTech : [];
    if (typeof data.visits === 'number') visitCount = data.visits;
  } else {
    var incoming = data.shifts || {};
    Object.keys(incoming).forEach(function (date) {
      if (!myShifts[date]) {
        myShifts[date] = incoming[date];
      } else {
        incoming[date].forEach(function (shift) {
          var exists = myShifts[date].some(function (s) {
            return s.title === shift.title && s.time === shift.time;
          });
          if (!exists) myShifts[date].push(shift);
        });
      }
    });
    (data.favorites || []).forEach(function (id) {
      if (favorites.indexOf(id) === -1) favorites.push(id);
    });
    (data.customTech || []).forEach(function (point) {
      var exists = customTechPoints.some(function (p) { return p.id === point.id; });
      if (!exists) customTechPoints.push(point);
    });
  }
  saveShifts();
  lsSetJson('lenta_favs', favorites);
  lsSetJson('lenta_custom_tech', customTechPoints);
  lsSet('lenta_visits', String(visitCount));
  refreshVisitBadge();
  importedPayload = null;
  closeModal('importConfirmModal');
  renderCalendar();
  showDayShifts(selectedDate);
  renderCards();
  showToast('✅ Данные загружены');
}
