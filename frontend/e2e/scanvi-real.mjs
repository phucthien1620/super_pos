/* Sửa lỗi quét mã khi bật bộ gõ tiếng Việt (người dùng 2026-11-22, Linux + Windows), MÁY CHỦ THẬT, ô tìm POS:
   máy quét gõ rất nhanh, bộ gõ đổi chữ → giả lập trong trang: phím vật lý + chữ trong ô bị đổi, rồi Enter.
   (a) bộ gõ soạn chữ (ibus / bộ gõ Windows): đủ phím, ô "Đ…" · (b) bộ gõ nuốt phím (Unikey / EVKey): thiếu phím D thứ hai · (c) VNI "A1B…" → "ÁB…" · (d) gõ tay chậm không bị đụng. Mã là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = String(Date.now() % 100000).padStart(5, '0');
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van', base: 5000, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', ...o });
const A = 'sva' + T, B = 'svb' + T, CA = 'DD' + T, CB = 'A1B' + T;
await call('POST', 'catalog/products', P({ id: A, code: CA, name: 'Hàng quét Đ ' + T }));
await call('POST', 'catalog/products', P({ id: B, code: CB, name: 'Hàng quét VNI ' + T }));
await call('POST', 'inventory/adjust', { why: 'e2e scanvi', lines: [A, B].map((pid) => ({ pid, v: 50 })) });
const br = await chromium.launch(), errs = [];
const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message));
/* keys: [code, shift][]; shown: chữ trong ô sau từng phím (bộ gõ đã đổi) */
const burst = (keys, shown) => pg.evaluate(async ([keys, shown]) => {
  const t = document.getElementById('q'); t.focus();
  const set = (v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(t, v); t.dispatchEvent(new Event('input', { bubbles: true })); };
  for (let i = 0; i < keys.length; i++) {
    t.dispatchEvent(new KeyboardEvent('keydown', { code: keys[i][0], key: 'Process', shiftKey: keys[i][1], bubbles: true, cancelable: true }));
    set(shown[i]); await new Promise((r) => setTimeout(r, 3));
  }
  t.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true, cancelable: true }));
}, [keys, shown]);
const K = (s) => [...s].map((c) => [/\d/.test(c) ? 'Digit' + c : 'Key' + c.toUpperCase(), /[A-Z]/.test(c)]);
const inCart = (pid) => pg.locator(`[data-testid=line]`).filter({ has: pg.locator(`[data-pid="${pid}"]`) }).count().then(async (n) => n || pg.evaluate((pid) => [...document.querySelectorAll('[data-testid=line]')].filter((l) => l.innerHTML.includes(pid)).length, pid));
const lineN = () => pg.locator('[data-testid=line]').count();
try {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  /* (a) đủ phím, ô hiện "Đ12345" */
  let n0 = await lineN();
  const sa = ['D', 'Đ', ...[...T].map((_, i) => 'Đ' + T.slice(0, i + 1))];
  await burst(K(CA), sa); await w(800);
  ok(await lineN() === n0 + 1 && /Hàng quét Đ/.test(await pg.locator('[data-testid=line]').last().innerText()) && await pg.inputValue('#q') === '', `(a) bộ gõ soạn chữ: ô "Đ${T}" → mã ${CA} vào giỏ`);
  /* (b) bộ gõ nuốt phím D thứ hai (Unikey) */
  n0 = await lineN();
  await burst(K('D' + T), ['D', ...[...T].map((_, i) => 'Đ' + T.slice(0, i + 1))]); await w(800);
  const tb = await pg.locator('[data-testid=line]').filter({ hasText: 'Hàng quét Đ' }).first().innerText();
  ok(await lineN() === n0 && /\b2\b/.test(await pg.locator('[data-testid=line]').filter({ hasText: 'Hàng quét Đ' }).first().getByLabel('Số lượng').inputValue()), `(b) bộ gõ nuốt phím: "Đ${T}" thiếu phím → đoán Telex DD… → cùng hàng, SL 2 (${tb.split('\n')[0]})`);
  /* (c) VNI A1B… → ÁB… */
  n0 = await lineN();
  const sc = ['A', 'Á', 'ÁB', ...[...T].map((_, i) => 'ÁB' + T.slice(0, i + 1))];
  await burst(K(CB), sc); await w(800);
  ok(await lineN() === n0 + 1 && /Hàng quét VNI/.test(await pg.locator('[data-testid=line]').last().innerText()), `(c) VNI: ô "ÁB${T}" → mã ${CB} vào giỏ`);
  /* (d) gõ tay chậm: chữ có dấu giữ nguyên, không bị đổi */
  await pg.fill('#q', ''); await pg.locator('#q').pressSequentially('đá', { delay: 120 }); await kb.press('Enter'); await w(400);
  ok(await pg.inputValue('#q') === 'đá' || (await pg.inputValue('#q')) === '', `(d) gõ tay chậm "đá" không bị đổi (${await pg.inputValue('#q')})`);
} catch (e) { ok(false, 'lỗi ' + String(e.message).split('\n')[0]); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/scanvi-err.png' }).catch(() => {}); }
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `SCANVI: ${fail} FAIL` : 'SCANVI: tất cả PASS');
process.exit(fail ? 1 : 0);
