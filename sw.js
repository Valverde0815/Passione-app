// 서비스 워커: 푸시 알림 받기 + 알림 누르면 앱 열기 + 앱 파일 업데이트 확인 (오프라인 캐시는 하지 않음)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// 앱 파일은 매번 서버에 "바뀌었는지" 확인 (GitHub Pages는 10분 캐시 → 업데이트가 늦게 보이는 문제 방지)
// 안 바뀌었으면 304로 바로 끝나서 느려지지 않음. 저장(오프라인 캐시)은 하지 않음
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).catch(() => fetch(req)));
});

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data.json(); } catch { d = { title: '모두의 축구', body: event.data?.text() || '' }; }
  event.waitUntil(self.registration.showNotification(d.title || '모두의 축구', {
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
