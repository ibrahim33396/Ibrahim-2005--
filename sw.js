// Service Worker - عصفور ستيل
// الاستراتيجية: الشبكة أولاً لملفات الموقع (حتى تصل التعديلات فوراً)، والكاش عند انقطاع الاتصال.
// عند نشر تعديل كبير غيّر رقم VERSION ليُحدَّث الكاش.
const VERSION = 'asfour-v4';
const CACHE = 'asfour-cache-' + VERSION;

const APP_SHELL = [
  './',
  './index.html',
  './app.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

// مكتبات خارجية يُسمح بتخزينها
const CDN_HOSTS = ['cdn.jsdelivr.net', 'www.gstatic.com'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(APP_SHELL.map(function (url) {
        return cache.add(url).catch(function () { /* تجاهل أي ملف غير موجود */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
                             .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isCdn = CDN_HOSTS.indexOf(url.hostname) !== -1;

  // لا نتدخل في اتصالات Firebase للبيانات (قاعدة البيانات تعمل مباشرة عبر الإنترنت)
  if (!sameOrigin && !isCdn) return;

  event.respondWith(
    fetch(sameOrigin ? new Request(req, { cache: 'no-cache' }) : req).then(function (res) {
      if (res && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (cached) {
        if (cached) return cached;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return new Response('', { status: 504, statusText: 'Offline' });
      });
    })
  );
});
