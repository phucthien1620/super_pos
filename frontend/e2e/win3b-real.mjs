/* WIN-1 đợt 3b · Print Agent do bộ cài đặt (agent_win.py chạy spos_agent.py bằng Python nhúng + Chromium headless shell).
   node e2e/win3b-real.mjs on [--may-in]   chờ máy chủ thấy Agent (≤ 90 giây); --may-in: Agent phải gửi được danh sách máy in Windows (pywin32)
   node e2e/win3b-real.mjs in              Agent ở chế độ máy in ảo (SPOS_OUT = AGENT_OUT): in bill K80 + phiếu A4 → lệnh "xong" + có ảnh / ESC/POS
   Cần REAL_URL (+ NODE_EXTRA_CA_CERTS), Chủ PIN 204816 (bộ cài tạo). */
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { asUser } from './seed.mjs';

const mode = process.argv[2];
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const until = async (f, ms) => { const t = Date.now(); for (;;) { const v = await f(); if (v || Date.now() - t > ms) return v; await new Promise((r) => setTimeout(r, 1000)); } };
const { call } = await asUser('Chủ');

if (mode === 'on') {
  const t0 = Date.now();
  const a = await until(async () => { const s = (await call('GET', 'print/jobs')).agent; return s.on && (!process.argv.includes('--may-in') || s.printers.length) ? s : null; }, 90000);
  const s = a || (await call('GET', 'print/jobs')).agent;
  ok(!!a, `máy chủ thấy Print Agent sau ${Math.round((Date.now() - t0) / 1000)} giây · máy ${s.host || '?'} · máy in: ${s.printers.join(', ') || '(không có)'}`);
} else if (mode === 'in') {
  const out = process.env.AGENT_OUT;
  const s = await until(async () => { const x = (await call('GET', 'print/jobs')).agent; return x.on && x.printers.includes('Máy in ảo (SPOS_OUT)') ? x : null; }, 90000);
  ok(!!s, 'Agent chạy lại ở chế độ máy in ảo');
  const html = (w) => `<!doctype html><meta charset="utf-8"><body style="margin:0;font:14px sans-serif;width:${w}">` +
    '<div class="prt"><h3>Super POS · in thử bộ cài Windows</h3><p>Ống nhựa PVC Bình Minh Ø21 dày 1.6 · 2 cây × 45.000 = 90.000</p></div></body>';
  for (const [dev, w, files] of [['k80', '72mm', (id) => [`${id}-k80-1.png`, `${id}-k80.bin`]], ['a4', '190mm', (id) => [`${id}-a4-1.png`]]]) {
    const j = await call('POST', 'print/jobs', { dev, title: `Thử ${dev}`, html: html(w) });
    const d = await until(async () => { const x = await call('GET', `print/jobs/${j.id}`); return ['xong', 'loi'].includes(x.st) ? x : null; }, 60000);
    ok(d?.st === 'xong', `lệnh ${dev} #${j.id}: ${d ? d.st + (d.err ? ' · ' + d.err : '') : 'chưa in sau 60 giây'}`);
    for (const f of files(j.id)) {
      const p = join(out, f);
      ok(existsSync(p) && statSync(p).size > 200, `có ${f}${existsSync(p) ? ` (${statSync(p).size} byte)` : ''}`);
    }
  }
} else {
  console.log('cách dùng: node e2e/win3b-real.mjs on [--may-in] | in');
  process.exit(2);
}
console.log(fail ? `${fail} FAIL` : 'XONG: đạt hết');
process.exit(fail ? 1 : 0);
