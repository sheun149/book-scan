/* 책 스캔 service worker — 앱 껍데기는 캐시, 화면·코드는 네트워크 우선 */
const CACHE = 'book-scan-v3';
const SHELL = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'manifest.json',
  'PretendardVariable.woff2',
  'vendor/jspdf.umd.min.js',
  'icons/icon-192.png',
  'icons/icon-512.png'
];
const FRESH = ['/', 'index.html', 'styles.css', 'app.js', 'manifest.json', 'sw.js'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const path = url.pathname.split('/').pop() || 'index.html';
  const fresh = req.mode === 'navigate' || FRESH.indexOf(path) >= 0;

  // 화면·코드는 네트워크 우선(새 버전이 바로 반영), 끊겼을 때만 캐시
  if (fresh) {
    e.respondWith(
      fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req.mode === 'navigate' ? 'index.html' : req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req.mode === 'navigate' ? 'index.html' : req).then(r => r || caches.match('./')))
    );
    return;
  }

  // 폰트·벤더·모델처럼 큰 자원은 캐시 우선 + 뒤에서 갱신
  e.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res && res.ok && (res.type === 'basic' || res.type === 'default')) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
