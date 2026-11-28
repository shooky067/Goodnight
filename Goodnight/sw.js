/* 나의 꿀잠 — 서비스 워커
   앱 파일과 폰트를 캐시해서 인터넷 없이도 열리게 합니다.
   index.html 등을 고친 뒤에는 아래 CACHE_VERSION 숫자를 올려 주세요. */
const CACHE_VERSION = 'v4';
const APP_CACHE = 'kkuljam-app-' + CACHE_VERSION;
const FONT_CACHE = 'kkuljam-font-' + CACHE_VERSION;
const APP_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];
const FONT_CSS = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const app = await caches.open(APP_CACHE);
    await app.addAll(APP_FILES);
    // 폰트 CSS는 미리 받아 두되, 실패해도 설치는 계속
    try { const font = await caches.open(FONT_CACHE); await font.add(new Request(FONT_CSS, { mode: 'cors' })); } catch (e) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('kkuljam-') && k !== APP_CACHE && k !== FONT_CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 폰트(CDN): 캐시 우선, 뒤에서 새로 받아 갱신
  if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('/pretendard')) {
    event.respondWith((async () => {
      const cache = await caches.open(FONT_CACHE);
      const hit = await cache.match(req);
      const net = fetch(req).then((res) => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => null);
      return hit || (await net) || new Response('', { status: 504 });
    })());
    return;
  }

  if (url.origin !== self.location.origin) return;

  // 페이지 이동: 네트워크 우선, 안 되면 캐시된 index.html
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        const cache = await caches.open(APP_CACHE); cache.put('./index.html', res.clone());
        return res;
      } catch (e) {
        return (await caches.match('./index.html')) || (await caches.match('./')) || new Response('오프라인', { status: 503 });
      }
    })());
    return;
  }

  // 그 밖의 앱 파일: 캐시 우선
  event.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.ok) { const cache = await caches.open(APP_CACHE); cache.put(req, res.clone()); }
      return res;
    } catch (e) { return new Response('', { status: 504 }); }
  })());
});
