/* OFF-1 1D: giữ trọn phần mềm trên máy để mở lại khi máy chủ tắt. Chỉ đăng ký trên máy Chủ đã bật (lib/off.ts). vite.config.ts điền tên bản và danh sách tệp.
   Bản mới tải ngầm rồi CHỜ: chỉ đổi khi người dùng bấm Cập nhật hoặc mở lại trang (không tự đổi lúc đang có giỏ). /api, /thu-off/ đi thẳng. */
const C = 'spos-app-__V__', FILES = __FILES__;
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('spos-app-') && k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), p = u.pathname === '/index.html' ? '/' : u.pathname;
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !FILES.includes(p)) return;
  e.respondWith(caches.open(C).then((c) => c.match(p)).then((r) => r || fetch(e.request)));
});
