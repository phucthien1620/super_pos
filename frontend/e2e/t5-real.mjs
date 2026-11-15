/* T5 · POS-10 duyệt theo mức với máy chủ THẬT ("đồng ý T5-1…T5-5", 2026-10-25). Chạy qua e2e/real.sh.
   Lan (nhân viên) hạ keo dưới sàn → PIN Chủ → nhãn "✔ Duyệt từ 20.000 · Chủ" → sửa lên 21.000 không hỏi → thanh toán, máy chủ nhận.
   Hạ thấp hơn mức → hỏi PIN lại. Gọi thẳng API: mã duyệt mức 20.000 mà gửi giá 19.000 → máy chủ từ chối. Hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const boss = await asUser('Chủ'), lan = await asUser('Lan');
const chuId = (await boss.call('GET', 'auth/staff')).find((u) => u.name === 'Chủ').id;
/* API: mức đã ký là giới hạn dưới */
const tok = (await lan.call('POST', 'auth/approve', { user: chuId, pin: '204816', why: 'T5 e2e', lv: { 'keo||lon': 20000 } })).tok;
const sale = (uid, unit, appr) => ({ uid, cid: 'walk', group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: unit, appr }], need: unit, pay: { cash: unit }, discount: { type: 'vnd', val: 0 } });
let msg = '';
try { await lan.call('POST', 'sales/invoices', sale('t5-api-1', 19000, tok)); } catch (e) { msg = e.message; }
ok(/→ 403/.test(msg) && /mức đã duyệt 20\.000đ/.test(msg), 'API: mã duyệt mức 20.000 gửi giá 19.000 → máy chủ từ chối (403)');
const old = (await lan.call('POST', 'auth/approve', { user: chuId, pin: '204816', why: 'T5 e2e' })).tok;
msg = ''; try { await lan.call('POST', 'sales/invoices', sale('t5-api-2', 20000, old)); } catch (e) { msg = e.message; }
ok(/→ 403/.test(msg) && /không ghi mức/.test(msg), 'API: mã duyệt không ghi mức (kiểu cũ) → từ chối');

const br = await chromium.launch(), errs = [];
const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
try {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
  await pg.locator('[role=option]', { hasText: 'Lan' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
  await pg.waitForSelector('[data-pid]'); await w(500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  await pg.locator('#q').click(); await pg.fill('#q', '1*keo'); await w(); await kb.press('Enter'); await w();
  const p = pg.locator('[data-testid=line] [aria-label="Đơn giá"]').first();
  const set = async (v) => { await p.fill(v); await p.press('Enter'); await w(); };
  const pin = async () => { await pg.waitForSelector('#pin-in'); await pg.getByRole('radio', { name: 'Chủ' }).click().catch(() => {}); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(800); };
  const tag = async () => ((await pg.getByTestId('ln-apv').count()) ? await pg.getByTestId('ln-apv').innerText() : '');
  await set('20.000'); await pin();
  ok(/Duyệt từ 20\.000 · Chủ/.test(await tag()), 'PIN Chủ: nhãn "✔ Duyệt từ 20.000 · Chủ" — ' + (await tag()));
  await set('21.000');
  ok(!(await pg.locator('#pin-in').count()) && /Duyệt từ 20\.000/.test(await tag()), 'sửa lên 21.000 (vẫn dưới sàn): không hỏi PIN');
  await set('19.000');
  ok((await pg.locator('#pin-in').count()) === 1 && /mức đã duyệt 20\.000đ/.test(await pg.locator('[data-modal]').last().innerText()), 'hạ 19.000: hỏi PIN lại (thấp hơn mức đã duyệt)');
  await kb.press('Escape'); await w();
  ok((await p.inputValue()) === '21.000', 'huỷ: giữ giá 21.000');
  await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await pg.click('#py-ok'); await w(2000);
  ok(!(await pg.getByTestId('pay-err').count()), 'thanh toán 21.000 bằng mã duyệt mức 20.000: không lỗi');
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  const inv = ((await boss.call('GET', 'sales/invoices?days=1')).invoices ?? []).find((x) => x.lines.some((l) => l.pid === 'keo' && l.total === 21000 && l.qty === 1));
  ok(!!inv, 'máy chủ nhận HĐ keo 1 × 21.000 ' + (inv?.no ?? ''));
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
} catch (e) { ok(false, 'lỗi: ' + e.message); }
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
