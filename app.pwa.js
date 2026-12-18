/* =========================================================================
   ЛЕНТА · Логистика — PWA, подключение элементов, запуск
   ========================================================================= */

var deferredPrompt = null;
var swRegistration = null;

window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredPrompt = e;
  var btn = $('#installPwaBtn');
  if (btn) btn.classList.remove('hidden');
});

function installApp() {
  if (!deferredPrompt) {
    showToast('Установка недоступна в этом браузере');
    return;
  }
  deferredPrompt.prompt();
  deferredPrompt.userChoice.then(function () {
    deferredPrompt = null;
    var btn = $('#installPwaBtn');
    if (btn) btn.classList.add('hidden');
  });
}

function showUpdateBanner() {
  var banner = $('#updateBanner');
  if (banner) banner.classList.remove('hidden');
}

function applyUpdate() {
  if (swRegistration && swRegistration.waiting) {
    swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
  } else {
    location.reload();
  }
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').then(function (reg) {
    swRegistration = reg;
    if (reg.waiting && navigator.serviceWorker.controller) showUpdateBanner();
    reg.addEventListener('updatefound', function () {
      var worker = reg.installing;
      if (!worker) return;
      worker.addEventListener('statechange', function () {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner();
      });
    });
  }).catch(function () { /* офлайн-режим без SW */ });
}

function updateConnectionBanner() {
  var banner = $('#offlineBanner');
  if (!banner) return;
  banner.classList.toggle('hidden', navigator.onLine);
}
window.addEventListener('online', updateConnectionBanner);
window.addEventListener('offline', updateConnectionBanner);

/* ------------------------------------------------------ Открытие модалок -- */
function openContactsModal() {
  playTickSound();
  openModal('contactsModal');
}
function openMechanicModal() {
  playTickSound();
  openModal('mechanicModal');
}
function openMonetkaModal() {
  playTickSound();
  openModal('monetkaModal');
}

/* ------------------------------------------------------------- Запуск -- */
function initApp() {
  applyTheme(currentTheme());
  applyTextSize(parseInt(lsGet('lenta_text_size') || '0', 10));

  visitCount = (visitCount || 0) + 1;
  lsSet('lenta_visits', String(visitCount));
  refreshVisitBadge();

  renderContacts();
  renderInstructions();
  buildScene();
  startSceneCycle();
  updateSpeedLimit();
  buildCitySlider();
  renderCards();
  initCalendar();

  var themeBtn = $('#themeToggleBtn');
  if (themeBtn) themeBtn.onclick = toggleTheme;

  var textBtn = $('#textSizeBtn');
  if (textBtn) textBtn.onclick = toggleTextSize;

  var calBtn = $('#calendarBtn');
  if (calBtn) calBtn.onclick = openCalendarModal;

  var installBtn = $('#installPwaBtn');
  if (installBtn) installBtn.onclick = installApp;

  var homeBtn = $('#homeBtn');
  if (homeBtn) homeBtn.onclick = function () {
    isTechMode = false;
    selectedCityFilter = 'all';
    isSortedByDistance = false;
    clearSearch();
    buildCitySlider();
    renderCards();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  var nearestBtn = $('#nearestBtn');
  if (nearestBtn) nearestBtn.onclick = sortByNearest;

  var voiceBtn = $('#voiceSearchBtn');
  if (voiceBtn) voiceBtn.onclick = startVoiceSearch;

  var clearBtn = $('#clearSearchBtn');
  if (clearBtn) clearBtn.onclick = function (e) { e.stopPropagation(); clearSearch(); };

  var input = $('#searchInput');
  if (input) {
    input.addEventListener('input', debounce(handleSearchInput, 140));
    input.addEventListener('focus', function () { if (input.value.trim()) renderAutocomplete(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        var box = $('#autocompleteList');
        var first = box ? box.querySelector('.ac-item') : null;
        if (first) first.click();
      }
      if (e.key === 'Escape') {
        var box2 = $('#autocompleteList');
        if (box2) { box2.classList.remove('is-open'); box2.innerHTML = ''; }
      }
    });
  }

  document.addEventListener('click', function (e) {
    if (!e.target.closest('.search-box')) {
      var box = $('#autocompleteList');
      if (box) { box.classList.remove('is-open'); }
    }
  });

  var badge = $('#visitCounterBadge');
  if (badge) badge.onclick = handleVisitReset;

  var stage = $('#centerStage');
  if (stage) {
    stage.onclick = openContactsModal;
    stage.onkeydown = function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openContactsModal(); }
    };
  }

  var speed = $('#speedContainer');
  if (speed) {
    speed.onclick = openMechanicModal;
    speed.onkeydown = function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMechanicModal(); }
    };
  }

  var prev = $('#calPrev');
  if (prev) prev.onclick = shiftCalendarPrev;
  var next = $('#calNext');
  if (next) next.onclick = shiftCalendarNext;

  $$('#newTechType .chip').forEach(function (chip) {
    chip.onclick = function () {
      newTechType = chip.getAttribute('data-type');
      $$('#newTechType .chip').forEach(function (c) { c.classList.toggle('is-on', c === chip); });
    };
  });

  var pickerSearch = $('#pickerSearch');
  if (pickerSearch) {
    pickerSearch.addEventListener('input', debounce(function () { renderStorePicker(pickerSearch.value); }, 120));
  }

  var techSearch = $('#techPickerSearch');
  if (techSearch) {
    techSearch.addEventListener('input', debounce(function () { renderTechPicker(techSearch.value); }, 120));
  }

  var fileInput = $('#backupFile');
  if (fileInput) {
    fileInput.onchange = function () {
      handleBackupFile(fileInput.files && fileInput.files[0]);
      fileInput.value = '';
    };
  }

  var mergeBtn = $('#importMergeBtn');
  if (mergeBtn) mergeBtn.onclick = function () { applyImport('merge'); };
  var replaceBtn = $('#importReplaceBtn');
  if (replaceBtn) replaceBtn.onclick = function () { applyImport('replace'); };

  var scrollHandler = function () { updateParallax(); };
  window.addEventListener('scroll', scrollHandler, { passive: true });

  updateConnectionBanner();
  registerServiceWorker();
  initProximity();

  setTimeout(function () { playStory(); }, 4500);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
