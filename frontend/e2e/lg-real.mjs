/* Mẫu in · cỡ chữ + logo với MÁY CHỦ THẬT + Print Agent máy in ảo (SPOS_OUT) ("đồng ý LG-1…LG-4"). Chạy qua e2e/real.sh, cần AGENT_PYTHONPATH.
   Chủ chọn logo + cỡ chữ K80 130% ở Thông tin cửa hàng → máy chủ lưu → tải lại còn → In thử K80: ảnh vẫn 576 chấm, phiếu dài ra (logo + chữ to), vùng đầu có logo;
   máy chủ chặn logo không phải PNG; Người nhà không đổi được. */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

if (!process.env.AGENT_PYTHONPATH) { console.log('SKIP lg-real: chưa đặt AGENT_PYTHONPATH'); process.exit(0); }
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const PY = process.env.PYTHON || 'python3', BE = new URL('../../backend', import.meta.url).pathname, OUT = mkdtempSync(join(tmpdir(), 'spos-lg-')), PYP = process.env.AGENT_PYTHONPATH;
const KEY = execFileSync(PY, ['manage.py', 'agentkey'], { cwd: BE, env: process.env }).toString().trim().split('\n').pop();
const agent = spawn(PY, [new URL('../../agent/spos_agent.py', import.meta.url).pathname], { env: { ...process.env, PYTHONPATH: PYP, SPOS_SERVER: BASE.replace(/\/$/, ''), SPOS_AGENT_KEY: KEY, SPOS_OUT: OUT }, stdio: 'ignore' });
process.on('exit', () => agent.kill());
const { call } = await asUser('Chủ');
const shop0 = (await call('GET', 'catalog')).shop;
await call('PUT', 'catalog/settings/printers', { k80: 'Máy in ảo', a4: 'Máy in ảo', tem: '' });
const until = async (f, ms = 60000) => { const t = Date.now(); for (;;) { const v = await f(); if (v || Date.now() - t > ms) return v; await new Promise((r) => setTimeout(r, 400)); } };
/* ảnh đen trắng: [rộng, cao, tỉ lệ điểm tối ở 12% đầu phiếu] */
const img = (f) => JSON.parse(execFileSync(PY, ['-I', '-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(PYP)}); from PIL import Image
im = Image.open(sys.argv[1]).convert('L'); w, h = im.size; top = im.crop((0, 0, w, max(1, h * 12 // 100))); px = list(top.getdata())
print(json.dumps([w, h, sum(1 for p in px if p < 128) / len(px)]))`, f]).toString());

const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const w = (t = 200) => pg.waitForTimeout(t);
const login = async () => { await pg.goto(BASE + '#/mau-in'); await w(1500); if (await pg.locator('[data-testid=login]').count()) { await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await pg.keyboard.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); } await w(800); while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await w(); } };
const testK80 = async () => {
  const n0 = Math.max(0, ...(await call('GET', 'print/jobs')).jobs.map((j) => j.id));
  await pg.locator('[data-t=prn]').click(); await w(500); await pg.click('#pt-k80'); await w();
  const j = await until(async () => (await call('GET', 'print/jobs')).jobs.find((x) => x.id > n0 && /In thử/.test(x.title) && x.st === 'xong'));
  const f = join(OUT, `${j?.id}-k80-1.png`); return existsSync(f) ? img(f) : null;
};
try {
  await login();
  const a = await testK80();
  ok(!!a && a[0] === 576, 'In thử K80 trước khi đổi: ảnh 576 chấm ' + JSON.stringify(a));
  await pg.locator('[data-t=shop]').click(); await w();
  const png = Buffer.from((await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 200); x.fillStyle = '#000'; x.fillRect(0, 0, 600, 200); return c.toDataURL('image/png'); })).split(',')[1], 'base64');
  if ((await pg.inputValue('#s-name')) !== 'Ngũ kim Minh Phát') { await pg.fill('#s-name', 'Ngũ kim Minh Phát'); await pg.click('#shop-save'); await w(800); }
  await pg.locator('[data-t=look]').click(); await w(); /* HT-2: logo, phông, cỡ chữ ở trang Giao diện phiếu */
  await pg.setInputFiles('#s-logo', { name: 'logo.png', mimeType: 'image/png', buffer: png }); await w(600);
  await pg.selectOption('#s-logow', 'l'); await pg.selectOption('#s-fz-K80', '1.3'); await pg.click('#shop-save'); await w(800);
  const st = (await call('GET', 'catalog')).shop.store;
  ok(/^data:image\/png;base64,/.test(st.logo ?? '') && st.logoW === 'l' && st.fz?.K80 === 1.3 && st.fz?.A4 === 1, 'LƯU: máy chủ lưu logo PNG, cỡ logo Lớn, cỡ chữ K80 130%');
  await pg.reload(); await w(500); await login(); await pg.locator('[data-t=look]').click(); await w();
  ok((await pg.getByTestId('logo-th').count()) === 1 && (await pg.inputValue('#s-fz-K80')) === '1.3' && (await pg.inputValue('#s-logow')) === 'l', 'tải lại: logo, cỡ logo, cỡ chữ còn');
  const b = await testK80();
  ok(!!b && b[0] === 576 && a && b[1] > a[1] * 1.3, 'In thử K80 sau khi đổi: vẫn 576 chấm (giấy giữ khổ), phiếu dài ra (logo + chữ 130%) ' + JSON.stringify([a, b]));
  ok(!!b && a && b[2] > a[2] + 0.2, 'vùng đầu phiếu có logo (nhiều điểm đen hơn hẳn) ' + JSON.stringify([a?.[2], b?.[2]]));
  /* máy chủ kiểm */
  const bad = await call('PUT', 'catalog/settings/shop', { ...shop0, store: { ...st, logo: 'data:image/png;base64,' + Buffer.from('GIF89a').toString('base64') } }).then(() => 0, (e) => String(e));
  ok(/400/.test(bad), 'máy chủ chặn logo không phải PNG');
  const hoa = await asUser('Cô Hoa');
  ok(await hoa.call('PUT', 'catalog/settings/shop', { ...shop0, store: { ...st, fz: { K80: 1 } } }).then(() => false, (e) => /403/.test(String(e))), 'Người nhà đổi cỡ chữ → máy chủ chặn 403');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
} catch (e) { ok(false, 'lỗi: ' + e.message); }
await call('PUT', 'catalog/settings/shop', shop0); /* trả lại cho các bộ sau */
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
