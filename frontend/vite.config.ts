import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  /* /api → backend Django (chạy thật: Caddy làm việc này, xem deploy/Caddyfile). Đổi máy chủ: API_URL=http://…:8000 */
  server: { host: true, proxy: { '/api': process.env.API_URL ?? 'http://127.0.0.1:8000' } },
  preview: { proxy: { '/api': process.env.API_URL ?? 'http://127.0.0.1:8000' } },
});
