/* Sửa lỗi theo báo cáo 2026-10-24 (bản giả, 1440 + 390):
   tab Dòng hàng có lẫn hàng thường không còn màn trắng ("reading 'stock'") · thuộc tính tên gần giống chỉ nhắc, vẫn tạo được (Chiều ≈ Chiều dài) · trùng hẳn vẫn chặn
   · ô cách tính vốn của loại không lặp lựa chọn trùng cách đang kế thừa */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 200) => pg.waitForTimeout(t);
  const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const open = async (q) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(); await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(400); await pg.fill('#q', q); await w(); await pg.press('#q', 'Enter'); await w(500); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  /* 1 · hàng thường vào dòng hàng có hàng nhiều loại */
  await open('keo dan');
  await pg.click('#e-line'); await w(80); await kb.type('Ống nước PVC'); await w(); await kb.press('Enter'); await w();
  await kb.press('Control+Enter'); await w(300);
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(300);
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+3'); await w(400);
  await pg.fill('#ln-q', 'Ống nước PVC'); await w(); await pg.locator('#ln-q').press('Enter'); await w(400);
  ok(!errs.some((e) => /stock/.test(e)) && await pg.locator('[data-testid=l-cov]').count() === 1, 'dòng hàng có lẫn hàng thường: không lỗi, vẫn hiện bảng so');
  ok(/Keo dán.*hàng thường \(không có loại\)/.test(await txt('[data-testid=l-cov]')), 'hàng thường ghi rõ "hàng thường (không có loại)", ô là "—"');
  /* 2 · thuộc tính gần giống / trùng hẳn */
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+2'); await w(300);
  const add = async (n) => { await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+a'); await w(300); await pg.fill('#na-lb', n); await pg.click('#na-ok'); await w(); };
  await add('Chiều dài'); if (await pg.locator('[data-testid=na-force]').count()) { await pg.click('[data-testid=na-force]'); await w(300); } /* "Chiều dài" cũng gần giống "Dài (mm)" */
  await add('Chiều');
  ok(/gần giống.*Chiều dài/.test(await txt('[data-modal]')) && await pg.locator('[data-testid=na-force]').count() === 1, 'tên gần giống ("Chiều" ≈ "Chiều dài"): nhắc + nút Vẫn tạo (trước đây chặn hẳn)');
  await pg.click('[data-testid=na-force]'); await w(300);
  ok(!(await pg.locator('[data-modal]').count()) && /Chiều(?! dài)/.test(await txt('[data-testid=tt-t]')), 'bấm Vẫn tạo: tạo được thuộc tính "Chiều"');
  await add('Màu');
  ok(/Đã có thuộc tính/.test(await txt('[data-modal]')) && !(await pg.locator('[data-testid=na-force]').count()), 'trùng hẳn tên ("Màu"): vẫn chặn, không có nút Vẫn tạo');
  await kb.press('Escape'); await w();
  /* 3 · ô vốn của loại */
  await open('ong pvc binh minh');
  if (W < 640) { await pg.click('#tab-loai'); await w(); }
  const ex = W < 640 ? '#cx-0' : '#ex-0'; await pg.click(ex); await w(300);
  const opts = await pg.evaluate(() => { const s = document.querySelector('select[id$="cc"]'); return s ? [...s.options].map((o) => o.textContent) : null; });
  const inh = opts && /\((Bình quân|Cố định)\)/.exec(opts[0])?.[1].toLowerCase();
  ok(!!opts && !!inh && !opts.slice(1).some((t) => t.includes(inh)), 'ô vốn của loại: không lặp lựa chọn trùng cách đang kế thừa · ' + JSON.stringify(opts));
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
