// 서비스 워커: 푸시 알림 받기 + 알림 누르면 앱 열기 + 앱 파일 보관(인터넷이 약해도 앱이 열리게)
const FILES = 'lockerroom-files-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== FILES) await caches.delete(k); // 예전 보관본 정리
  await self.clients.claim();
})()));

// 앱 파일: 항상 서버에 "바뀌었는지" 먼저 확인 (GitHub Pages는 10분 캐시 → 업데이트가 늦게 보이는 문제 방지)
// 받은 파일은 보관해 두고, 서버가 4초 안에 답이 없거나 연결이 안 되면 보관본으로 엶
// 서버 데이터(Supabase)는 여기서 다루지 않음 → js/remote.js가 마지막으로 받은 내용을 따로 보관
const SLOW = 4000;
const LIB = 'https://cdn.jsdelivr.net/';   // Supabase 라이브러리
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  if (req.method !== 'GET' || !(own || req.url.startsWith(LIB))) return;
  const key = own ? url.origin + url.pathname : req.url; // ?code= 같은 로그인 주소도 같은 파일로
  event.respondWith((async () => {
    const cache = await caches.open(FILES);
    const net = fetch(own ? req.url : req, own ? { cache: 'no-cache', credentials: 'same-origin' } : undefined)
      .then((res) => {
        if (res.ok) cache.put(key, res.clone());
        return res;
      });
    const late = new Promise((resolve) => setTimeout(resolve, SLOW));
    try {
      const res = await Promise.race([net, late]);
      if (res) return res;
    } catch { /* 연결 안 됨 → 보관본 */ }
    const saved = await cache.match(key);
    if (saved) {
      net.catch(() => {}); // 늦게라도 받으면 다음을 위해 보관만
      return saved;
    }
    return net; // 보관본이 없으면 서버 응답을 끝까지 기다림
  })());
});

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data.json(); } catch { d = { title: '모두의 라커룸', body: event.data?.text() || '' }; }
  self.clients.matchAll().then((cs) => cs.forEach((c) => c.postMessage('push'))); // 열린 앱의 🔔 숫자 갱신
  event.waitUntil(self.registration.showNotification(d.title || '모두의 라커룸', {
    body: d.body || '',
    icon: 'assets/icons/icon-192.png',
    badge: 'assets/icons/badge-96.png',
    data: { url: d.url || '' },
    ...(d.tag ? { tag: d.tag, renotify: true } : {}),
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(self.registration.scope + (event.notification.data?.url || ''), self.location).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = wins.find((w) => w.url.startsWith(self.registration.scope));
    if (win) { await win.focus(); return win.navigate(target).catch(() => {}); }
    return self.clients.openWindow(target);
  })());
});
