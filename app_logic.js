// app_logic.js

// 1. АВТОМАТИЧЕСКИЙ ПАРСЕР RAW DATA (TSV -> JSON)
window.addEventListener('DOMContentLoaded', () => {
  if (window.rawData) {
    window.stores = window.rawData
      .split('\n')
      .filter(line => line.trim().length > 0)
      .map(line => {
        const cols = line.split('\t');
        return {
          id: cols[0]?.trim(),
          code: cols[1]?.trim(),
          address: cols[2]?.trim() || '',
          city: cols[3]?.trim() || '',
          interval1: cols[4]?.trim() || '',
          interval2: cols[5]?.trim() || '',
          interval3: cols[6]?.trim() || '',
          is24_7: cols[7]?.trim() === 'Да',
          openTime: cols[8]?.trim() || '',
          closeTime: cols[9]?.trim() || ''
        };
      });
    console.log(`✅ Загружено ${window.stores.length} магазинов из rawData.`);
  }
});

// 2. УНИВЕРСАЛЬНАЯ ФУНКЦИЯ МАРШРУТОВ (С ФОЛЛБЭКОМ)
// Если для ID нет customRoute, ссылка сгенерируется автоматически по координатам
window.openRoute = function(id, lat, lon) {
  let url = window.customRoutes && window.customRoutes[id];
  if (!url && lat && lon) {
    url = `https://yandex.ru/maps/?rtext=~${lat},${lon}&rtt=auto`;
  }
  if (url) {
    window.open(url, '_blank');
  } else {
    alert('Маршрут для этой точки пока не задан.');
  }
};

// 3. РЕГИСТРАЦИЯ SERVICE WORKER (PWA)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then(reg => console.log('✅ Service Worker зарегистрирован!', reg.scope))
      .catch(err => console.warn('⚠️ Ошибка регистрации SW:', err));
  });
}
