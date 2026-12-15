const CACHE = 'pocket-ledger-v99-engel-clean';
const ASSETS = ['./', './index.html', './styles.css?v=1.3.0-test31', './money-backup-import.js?v=1.3.0-test2', './ledger-core.js?v=1.3.0-test30', './ledger-catalog.js?v=1.3.0-test2', './entry-category-picker.js?v=1.3.0-test2', './quick-entry-native.js?v=1.3.0-test2', './app.js?v=1.3.0-test30', './vendor/xlsx.full.min.js?v=1.3.0-test2', './vendor/fflate.min.js?v=1.3.0-test2', './sounds/soft/open.mp3', './sounds/soft/close.mp3', './sounds/soft/success.mp3', './sounds/soft/delete.mp3', './sounds/soft/undo.mp3', './sounds/soft/progress-step.mp3', './sounds/soft/achievement.mp3', './sounds/soft/complete.mp3', './sounds/soft/warning.mp3', './assets/desktop-pet/pet-chibi-pixel-peek-left-256.png', './manifest.webmanifest', './icon.svg'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim())
));
self.addEventListener('fetch', event => {
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('./index.html')));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request)));
});
