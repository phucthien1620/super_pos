/* Lỗi người dùng 2026-12-21: bật "Hàng trong giỏ lên đầu lưới" → quét mã không nhận ra thêm nhầm hàng đang trong giỏ (ô đầu lưới).
   MÁY CHỦ THẬT, 1280: (a) giỏ có A, quét mã lạ → giỏ không đổi, lưới không chèn A · (b) quét mã B → thêm B · (c) gõ chữ khớp A → A vẫn lên đầu · (d) ô trống → hàng giỏ lên đầu như cũ. Mã là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = String(Date.now() % 100000).padStart(5, '0');
const P = (o) => ({ alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', costR: 0, lastR: 0, quoteR: 0, quoteNcc: '', costAt: '', lastAt: '', lastNcc: '', st: 'ban', cat: 'dn-van', base: 5000, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', ...o });
const A = 'cfa' + T, B = 'cfb' + T, CA = 'AT-D24-' + T, CB = 'BXCQ' + T;
await call('POST', 'catalog/products', P({ id: A, code: CA, name: 'Hàng giỏ CF ' + T }));
await call('POST', 'catalog/products', P({ id: B, code: CB, name: 'Hàng quét CF ' + T }));
await call('POST', 'inventory/adjust', { why: 'e2e cf1', lines: [A, B].map((pid) => ({ pid, v: 50 })) });
const br = await chromium.launch(), errs = [];
const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
pg.on('pageerror', (e) => errs.push(e.message));
const lines = () => pg.locator('[data-testid=line]').allInnerTexts();
const scan = async (c) => { await pg.fill('#q', ''); await pg.locator('#q').pressSequentially(c, { delay: 5 }); await kb.press('Enter'); await w(700); };
try {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  for (let i = 0; i < 3 && !await pg.getByTestId('dsp-cf').isVisible(); i++) { await pg.getByTestId('dsp').click(); await w(400); }
  if (!await pg.getByTestId('dsp-cf').isChecked()) await pg.getByTestId('dsp-cf').check();
  ok(await pg.getByTestId('dsp-cf').isChecked(), 'bật "Hàng trong giỏ lên đầu lưới"');
  await kb.press('Escape'); await w(300);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
  await scan(CA);
  let l = await lines();
  ok(l.length === 1 && l[0].includes('Hàng giỏ CF'), `quét ${CA} → A vào giỏ (${l.length} dòng)`);
  /* (a) mã lạ */
  await pg.fill('#q', 'ZQX' + T); await w(700);
  ok(!await pg.locator(`[data-pid="${A}"]`).count(), '(a) gõ mã lạ: lưới không chèn hàng giỏ A');
  await kb.press('Enter'); await w(700);
  l = await lines();
  ok(l.length === 1 && /\b1\b/.test(await pg.locator('[data-testid=line]').first().getByLabel('Số lượng').inputValue()), `(a) Enter mã lạ: giỏ vẫn 1 dòng A SL 1 (${l.length} dòng)`);
  /* (b) mã B */
  await scan(CB);
  l = await lines();
  ok(l.length === 2 && l.some((x) => x.includes('Hàng quét CF')), `(b) quét ${CB} → B vào giỏ, không phải A (${l.length} dòng)`);
  /* (c) chữ khớp cả A và B → hàng giỏ khớp lên đầu */
  await pg.fill('#q', 'CF ' + T); await w(800);
  const first = await pg.locator('#pgrid [data-pid], [data-pid]').first().getAttribute('data-pid');
  ok(first === A || first === B, `(c) gõ chữ khớp: ô đầu là hàng giỏ có khớp (${first})`);
  /* (d) ô trống → hàng giỏ lên đầu */
  await pg.fill('#q', ''); await w(800);
  const f2 = await pg.locator('[data-pid]').first().getAttribute('data-pid');
  ok(f2 === A || f2 === B, `(d) ô tìm trống: hàng giỏ lên đầu lưới như cũ (${f2})`);
  /* (e) máy quét chậm (60ms/ký tự) bắn mã khi đang ở ô SL dòng A → mã sang ô tìm, B +1, SL A giữ nguyên */
  const lA = pg.locator('[data-testid=line]').filter({ hasText: 'Hàng giỏ CF' }).first(), lB = pg.locator('[data-testid=line]').filter({ hasText: 'Hàng quét CF' }).first();
  const sa0 = await lA.getByLabel('Số lượng').inputValue(), sb0 = await lB.getByLabel('Số lượng').inputValue();
  await lA.getByLabel('Số lượng').click(); await lA.getByLabel('Số lượng').pressSequentially(CB, { delay: 60 }); await kb.press('Enter'); await w(900);
  const sa1 = await lA.getByLabel('Số lượng').inputValue(), sb1 = await lB.getByLabel('Số lượng').inputValue();
  ok(sa1 === sa0 && Number(sb1) === Number(sb0) + 1 && (await lines()).length === 2, `(e) quét chậm vào ô SL dòng A: SL A giữ ${sa0}→${sa1}, B ${sb0}→${sb1}`);
  /* (f) gõ tay "70k" ở ô Đơn giá vẫn là giá 70.000 (không bị coi là mã) */
  const pr = lA.getByLabel('Đơn giá');
  if (await pr.count()) { await pr.click(); await pr.fill(''); await pr.pressSequentially('70k', { delay: 120 }); await kb.press('Enter'); await w(900);
    for (const b of ['self-ok']) if (await pg.getByTestId(b).count()) { await pg.getByTestId(b).click(); await w(500); }
    ok((await pr.inputValue()).replace(/\D/g, '') === '70000', `(f) gõ 70k ở ô Đơn giá → ${await pr.inputValue()}`); }
  else ok(false, '(f) không thấy ô Đơn giá');
  await pg.getByTestId('dsp').click().catch(() => {}); await w(300); if (await pg.getByTestId('dsp-cf').isVisible() && await pg.getByTestId('dsp-cf').isChecked()) await pg.getByTestId('dsp-cf').uncheck();
} catch (e) { ok(false, 'lỗi ' + String(e.message).split('\n')[0]); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/cf1-err.png' }).catch(() => {}); }
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `CF1: ${fail} FAIL` : 'CF1: tất cả PASS');
process.exit(fail ? 1 : 0);
