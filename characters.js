/* =======================================================
   СИСТЕМА АНИМАЦИИ ПЕРСОНАЖЕЙ
   Света (диспетчер) + Марина (диспетчер) + Механик
   ======================================================= */

(function() {
  'use strict';

  // ---- SVG ШАБЛОНЫ ПЕРСОНАЖЕЙ ----
  const SVG_SVETA = `
    <svg viewBox="0 0 100 160">
      <!-- Волосы задние -->
      <ellipse cx="50" cy="42" rx="30" ry="34" fill="#7c3aed"/>
      <!-- Тело (блузка) -->
      <g class="char-body">
        <rect x="28" y="78" width="44" height="60" rx="10" fill="#a78bfa"/>
        <rect x="44" y="78" width="12" height="60" fill="#c4b5fd"/>
        <!-- Левая рука -->
        <g class="arm-left">
          <rect x="18" y="82" width="14" height="36" rx="7" fill="#a78bfa"/>
          <circle cx="25" cy="120" r="6" fill="#fde68a"/>
        </g>
        <!-- Правая рука -->
        <g class="arm-right">
          <rect x="68" y="82" width="14" height="36" rx="7" fill="#a78bfa"/>
          <circle cx="75" cy="120" r="6" fill="#fde68a"/>
        </g>
        <!-- Шея -->
        <rect x="44" y="68" width="12" height="14" fill="#fde68a"/>
        <!-- Голова -->
        <g class="char-head">
          <circle cx="50" cy="42" r="26" fill="#fef3c7"/>
          <!-- Волосы передние -->
          <path d="M24,42 Q22,14 50,12 Q78,14 76,42 Q72,30 60,28 Q55,32 50,30 Q45,32 40,28 Q28,30 24,42 Z" fill="#7c3aed"/>
          <!-- Глаза -->
          <ellipse class="char-eye" cx="41" cy="43" rx="2.5" ry="3.5" fill="#1f2937"/>
          <ellipse class="char-eye" cx="59" cy="43" rx="2.5" ry="3.5" fill="#1f2937"/>
          <!-- Румяна -->
          <ellipse cx="35" cy="50" rx="3" ry="2" fill="#fca5a5" opacity="0.6"/>
          <ellipse cx="65" cy="50" rx="3" ry="2" fill="#fca5a5" opacity="0.6"/>
          <!-- Улыбка -->
          <path d="M43,52 Q50,58 57,52" stroke="#1f2937" stroke-width="1.5" fill="none" stroke-linecap="round"/>
          <!-- Сережки -->
          <circle cx="24" cy="48" r="2" fill="#fbbf24"/>
          <circle cx="76" cy="48" r="2" fill="#fbbf24"/>
        </g>
      </g>
    </svg>
  `;

  const SVG_MARINA = `
    <svg viewBox="0 0 100 160">
      <ellipse cx="50" cy="42" rx="30" ry="34" fill="#f97316"/>
      <g class="char-body">
        <rect x="28" y="78" width="44" height="60" rx="10" fill="#fb923c"/>
        <rect x="44" y="78" width="12" height="60" fill="#fdba74"/>
        <g class="arm-left">
          <rect x="18" y="82" width="14" height="36" rx="7" fill="#fb923c"/>
          <circle cx="25" cy="120" r="6" fill="#fde68a"/>
        </g>
        <g class="arm-right">
          <rect x="68" y="82" width="14" height="36" rx="7" fill="#fb923c"/>
          <circle cx="75" cy="120" r="6" fill="#fde68a"/>
        </g>
        <rect x="44" y="68" width="12" height="14" fill="#fde68a"/>
        <g class="char-head">
          <circle cx="50" cy="42" r="26" fill="#fef3c7"/>
          <path d="M24,42 Q22,14 50,12 Q78,14 76,42 Q72,30 60,28 Q55,32 50,30 Q45,32 40,28 Q28,30 24,42 Z" fill="#f97316"/>
          <ellipse class="char-eye" cx="41" cy="43" rx="2.5" ry="3.5" fill="#1f2937"/>
          <ellipse class="char-eye" cx="59" cy="43" rx="2.5" ry="3.5" fill="#1f2937"/>
          <ellipse cx="35" cy="50" rx="3" ry="2" fill="#fca5a5" opacity="0.6"/>
          <ellipse cx="65" cy="50" rx="3" ry="2" fill="#fca5a5" opacity="0.6"/>
          <path d="M43,52 Q50,58 57,52" stroke="#1f2937" stroke-width="1.5" fill="none" stroke-linecap="round"/>
          <circle cx="24" cy="48" r="2" fill="#fbbf24"/>
          <circle cx="76" cy="48" r="2" fill="#fbbf24"/>
        </g>
      </g>
    </svg>
  `;

  const SVG_MECH = `
    <svg viewBox="0 0 100 160">
      <g class="char-body">
        <!-- Тело / комбинезон -->
        <rect x="26" y="78" width="48" height="62" rx="10" fill="#1e40af"/>
        <rect x="44" y="80" width="12" height="60" fill="#3b82f6"/>
        <!-- Молния -->
        <line x1="50" y1="80" x2="50" y2="140" stroke="#1e3a8a" stroke-width="1.5"/>
        <!-- Левая рука -->
        <g class="arm-left">
          <rect x="16" y="82" width="14" height="36" rx="7" fill="#1e40af"/>
          <circle cx="23" cy="120" r="6" fill="#fde68a"/>
        </g>
        <!-- Правая рука (с гаечным ключом) -->
        <g class="arm-right">
          <rect x="70" y="82" width="14" height="36" rx="7" fill="#1e40af"/>
          <circle cx="77" cy="120" r="6" fill="#fde68a"/>
          <!-- Гаечный ключ -->
          <g class="wrench">
            <rect x="72" y="118" width="3" height="22" fill="#94a3b8" transform="rotate(20 73 130)"/>
            <path d="M70,116 L78,116 L74,110 Z" fill="#94a3b8"/>
          </g>
        </g>
        <!-- Шея -->
        <rect x="44" y="68" width="12" height="14" fill="#fde68a"/>
        <!-- Голова -->
        <g class="char-head">
          <circle cx="50" cy="42" r="26" fill="#fef3c7"/>
          <!-- Волосы -->
          <path d="M26,38 Q28,20 50,18 Q72,20 74,38 Q70,32 60,32 Q50,36 40,32 Q30,32 26,38 Z" fill="#78350f"/>
          <!-- Кепка -->
          <path d="M22,30 Q50,10 78,30 L76,32 Q50,20 24,32 Z" fill="#dc2626"/>
          <rect x="22" y="30" width="56" height="4" rx="2" fill="#dc2626"/>
          <!-- Козырёк -->
          <rect x="68" y="32" width="20" height="5" rx="2.5" fill="#991b1b"/>
          <!-- Глаза -->
          <ellipse class="char-eye" cx="41" cy="43" rx="2.5" ry="3.5" fill="#1f2937"/>
          <ellipse class="char-eye" cx="59" cy="43" rx="2.5" ry="3.5" fill="#1f2937"/>
          <!-- Брови суровые -->
          <line x1="36" y1="37" x2="46" y2="39" stroke="#78350f" stroke-width="2" stroke-linecap="round"/>
          <line x1="64" y1="37" x2="54" y2="39" stroke="#78350f" stroke-width="2" stroke-linecap="round"/>
          <!-- Улыбка -->
          <path d="M44,52 Q50,55 56,52" stroke="#1f2937" stroke-width="1.5" fill="none" stroke-linecap="round"/>
        </g>
      </g>
      <!-- Слёзка пота -->
      <div class="sweat-drop"></div>
    </svg>
  `;

  // ---- ИНИЦИАЛИЗАЦИЯ ----
  function buildStage() {
    const stage = document.getElementById('characterStage');
    if (!stage || stage.dataset.built) return;
    stage.dataset.built = '1';

    stage.innerHTML = `
      <div class="alert-pulse" id="alertPulse"></div>
      <div class="story-status" id="storyStatus">🎬 Сцена: ...</div>

      <div id="girlsGroup">
        <div class="character" id="charSveta">
          ${SVG_SVETA}
          <div class="story-bubble bubble-left" id="bubbleSveta"></div>
        </div>
        <div class="character" id="charMarina">
          ${SVG_MARINA}
          <div class="story-bubble bubble-right" id="bubbleMarina"></div>
        </div>
      </div>

      <div id="mechGroup">
        <div class="character" id="charMech" style="opacity:0; transform:translateX(300px);">
          ${SVG_MECH}
          <div class="story-bubble bubble-mech" id="bubbleMech"></div>
        </div>
      </div>

      <div class="paper-doc" id="paperDoc"></div>
      <div class="coffee-cup" id="coffeeCup"></div>

      <button id="storyBtn">▶ Сцена</button>
    `;

    document.getElementById('storyBtn').addEventListener('click', () => {
      playScene(Math.floor(Math.random() * 5));
    });
  }

  // ---- ВСПОМОГАТЕЛЬНЫЕ ----
  function el(id) { return document.getElementById(id); }
  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
  function addClass(node, cls, dur = 800) {
    if (!node) return;
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
    setTimeout(() => node.classList.remove(cls), dur);
  }
  function showBubble(who, text, dur = 2200) {
    const map = { sveta: 'bubbleSveta', marina: 'bubbleMarina', mech: 'bubbleMech' };
    const b = el(map[who]);
    if (!b) return;
    b.textContent = text;
    b.classList.add('show');
    setTimeout(() => b.classList.remove('show'), dur);
  }
  function status(text) {
    const s = el('storyStatus');
    if (!s) return;
    s.textContent = text;
    s.classList.add('show');
  }
  function hideStatus() {
    const s = el('storyStatus');
    if (s) s.classList.remove('show');
  }
  function floatIcon(parent, emoji) {
    if (!parent) return;
    const span = document.createElement('span');
    span.className = 'float-icon';
    span.textContent = emoji;
    span.style.left = (30 + Math.random() * 40) + '%';
    span.style.top = '20%';
    parent.style.position = 'relative';
    parent.appendChild(span);
    requestAnimationFrame(() => span.classList.add('anim'));
    setTimeout(() => span.remove(), 1700);
  }

  // ---- СЦЕНАРИИ ----

  // Сцена 1: Утреннее приветствие
  async function sceneMorning() {
    status('🌅 Утро, планёрка...');
    const stage = el('characterStage');
    stage.classList.add('story-mode');

    await sleep(300);
    addClass(el('charSveta'), 'anim-wave', 2400);
    showBubble('sveta', 'Доброе утро, Марин! ☀️', 2200);
    await sleep(900);

    addClass(el('charMarina'), 'anim-nod', 800);
    showBubble('marina', 'Утречко! Кофе будешь? ☕', 2200);
    await sleep(2000);

    // Кофе летит
    const cup = el('coffeeCup');
    cup.classList.add('fly');
    setTimeout(() => cup.classList.remove('fly'), 1300);
    await sleep(1400);

    showBubble('sveta', 'Спасибо! 💜', 1800);
    addClass(el('charSveta'), 'anim-laugh', 2100);

    await sleep(2000);
    stage.classList.remove('story-mode');
    hideStatus();
  }

  // Сцена 2: Обсуждение смены (печатают)
  async function sceneWork() {
    status('💻 Работа кипит...');
    const stage = el('characterStage');
    stage.classList.add('story-mode');

    addClass(el('charSveta'), 'anim-typing', 4000);
    addClass(el('charMarina'), 'anim-typing', 4000);
    showBubble('marina', 'Смена на 8 машин... 🚛', 2400);
    await sleep(1600);

    showBubble('sveta', 'Принято. Монетка в приоритет!', 2400);
    await sleep(2400);

    addClass(el('charMarina'), 'anim-nod', 700);
    showBubble('marina', 'Так точно! 📋', 1800);

    await sleep(2200);
    stage.classList.remove('story-mode');
    hideStatus();
  }

  // Сцена 3: Передача документов
  async function scenePaper() {
    status('📄 Передача путевых листов...');
    const stage = el('characterStage');
    stage.classList.add('story-mode');

    showBubble('sveta', 'Лови путевки! 🗂️', 1800);
    addClass(el('charSveta'), 'anim-wave', 1000);
    await sleep(700);

    // Летит бумажка
    const paper = el('paperDoc');
    paper.classList.add('fly');
    setTimeout(() => paper.classList.remove('fly'), 1500);
    await sleep(1300);

    addClass(el('charMarina'), 'anim-jump', 700);
    showBubble('marina', 'Поймала! 🎯', 1800);
    await sleep(2000);

    showBubble('sveta', 'Не потеряй — там СКЗИ!', 2400);
    await sleep(1400);
    addClass(el('charMarina'), 'anim-nod', 600);
    showBubble('marina', 'Всё под контролем!', 1800);

    await sleep(2000);
    stage.classList.remove('story-mode');
    hideStatus();
  }

  // Сцена 4: Приходит механик
  async function sceneMech() {
    status('🔧 Механик на связи...');
    const stage = el('characterStage');
    stage.classList.add('story-mode');

    const mech = el('charMech');
    mech.style.opacity = '1';
    mech.classList.add('anim-walk-in');
    addClass(mech, 'anim-wrench', 6000);

    await sleep(900);
    showBubble('mech', 'Скорость — 80! 🛑', 2400);
    await sleep(1500);

    // Света удивляется
    addClass(el('charSveta'), 'anim-jump', 700);
    showBubble('sveta', 'Ой! Напугал... 😱', 1800);
    await sleep(1800);

    // Пот у механика — он смотрит на список
    const sweat = mech.querySelector('.sweat-drop');
    if (sweat) {
      sweat.classList.add('anim');
      setTimeout(() => sweat.classList.remove('anim'), 1500);
    }
    showBubble('mech', 'Ой... 40 заявок 😅', 2400);
    await sleep(2200);

    // Марина смеётся
    addClass(el('charMarina'), 'anim-laugh', 2100);
    showBubble('marina', 'Держись, механик! 😂', 2400);
    await sleep(2300);

    mech.classList.remove('anim-wrench');
    mech.classList.add('anim-walk-out');
    setTimeout(() => {
      mech.style.opacity = '0';
      mech.classList.remove('anim-walk-out');
    }, 900);

    await sleep(1200);
    stage.classList.remove('story-mode');
    hideStatus();
  }

  // Сцена 5: Тревога (алярм!)
  async function sceneAlert() {
    status('🚨 ВНИМАНИЕ! СРОЧНЫЙ РЕЙС!');
    const stage = el('characterStage');
    stage.classList.add('story-mode');

    addClass(el('alertPulse'), 'anim', 2500);
    await sleep(300);

    addClass(el('charSveta'), 'anim-jump', 800);
    floatIcon(el('charSveta'), '❗');
    showBubble('sveta', 'Срочно! Заморозка! ❄️', 2200);
    await sleep(1200);

    addClass(el('charMarina'), 'anim-jump', 800);
    floatIcon(el('charMarina'), '❗');
    showBubble('marina', 'Звоню на склад! 📞', 2200);
    await sleep(2000);

    // Света успокаивает
    addClass(el('charSveta'), 'anim-nod', 700);
    showBubble('sveta', 'Спокойно, успеваем!', 2000);
    await sleep(1800);

    addClass(el('charMarina'), 'anim-nod', 700);
    showBubble('marina', 'Уже в пути! 🚛', 2000);
    await sleep(2000);

    stage.classList.remove('story-mode');
    hideStatus();
  }

  const scenes = [sceneMorning, sceneWork, scenePaper, sceneMech, sceneAlert];
  async function playScene(idx) {
    const btn = el('storyBtn');
    if (btn) btn.disabled = true;
    try {
      await scenes[idx]();
    } catch(e) { console.warn('scene error', e); }
    if (btn) btn.disabled = false;
  }

  // ---- АВТОЗАПУСК ПРИ ЗАГРУЗКЕ ----
  window.addEventListener('DOMContentLoaded', () => {
    buildStage();
    // Первая сцена через 1.5 секунды
    setTimeout(() => playScene(0), 1500);
    // Циклический запуск каждые 25 секунд
    setInterval(() => {
      // Не запускаем, если вкладка неактивна
      if (document.hidden) return;
      const btn = el('storyBtn');
      if (btn && !btn.disabled) playScene(Math.floor(Math.random() * 5));
    }, 25000);
  });

  // Экспорт для внешнего триггера
  window.playCharacterScene = playScene;
  window.characterScenes = { morning: 0, work: 1, paper: 2, mech: 3, alert: 4 };
})();
