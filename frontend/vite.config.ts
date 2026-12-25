import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

/* OFF-1 1D: sw.js = src/sw.js + danh sách file của bản build này (tên file đã mang mã băm nội dung → đổi bản là đổi mã) */
const sw = (): Plugin => ({ name: 'spos-sw', apply: 'build', generateBundle: { order: 'post', handler(_, b) {
  const files = ['/', '/app.webmanifest', '/icon.png', '/icon512.png', ...Object.keys(b).filter((f) => f !== 'index.html' && !f.endsWith('.woff')) /* trình duyệt có service worker đều dùng woff2 */.sort().map((f) => '/' + f)];
  const html = b['index.html'], v = createHash('sha256').update(JSON.stringify(files) + (html?.type === 'asset' ? String(html.source) : '')).digest('hex').slice(0, 12);
  const src = readFileSync('src/sw.js', 'utf8'); if (src.split('__V__').length !== 2 || src.split('__FILES__').length !== 2) this.error('src/sw.js: __V__ và __FILES__ phải có đúng một chỗ');
  this.emitFile({ type: 'asset', fileName: 'sw.js', source: src.replace('__V__', v).replace('__FILES__', JSON.stringify(files)) });
} } });

export default defineConfig({
  plugins: [react(), tailwindcss(), sw()],
  /* /api → backend Django (chạy thật: Caddy làm việc này, xem deploy/Caddyfile). Đổi máy chủ: API_URL=http://…:8000 */
  server: { host: true, proxy: { '/api': process.env.API_URL ?? 'http://127.0.0.1:8000' } },
  preview: { proxy: { '/api': process.env.API_URL ?? 'http://127.0.0.1:8000' } },
});
