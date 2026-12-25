/* OFF-1 Đợt 0: chỉ giữ trang thử trong /thu-off/. Phạm vi là thư mục này nên không đụng màn bán hàng. */
const C = 'thu-off-1', FILES = ['./index.html', './manifest.webmanifest', './icon.png', './icon512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('thu-off-') && k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), dir = new URL('./', self.location).pathname;
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(dir)) return; /* /api đi thẳng */
  e.respondWith(caches.match(u.pathname === dir ? './index.html' : e.request, { ignoreSearch: true }).then((r) => (!r ? fetch(e.request) : r.redirected ? new Response(r.body, { headers: r.headers }) /* trình duyệt không nhận bản cất đã chuyển hướng */ : r)));
});
