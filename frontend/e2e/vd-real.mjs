/* Vốn đầu với MÁY CHỦ THẬT ("đồng ý VD-1…VD-4"). Chạy qua e2e/real.sh.
   Chủ tạo hàng nhiều loại vốn BQ có tồn + vốn đầu ở hồ sơ → máy chủ: vốn loại = vốn đầu, phiếu "Tồn khi tạo hàng" ghi vốn đầu kỳ từng dòng; loại không gõ vốn → trống. */
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const PY = process.env.PYTHON || 'python3', BE = new URL('../../backend', import.meta.url).pathname, NAME = 'Ống thử vốn đầu';
const { call } = await asUser('Chủ');
const br = await chromium.launch(), pg = await edPg(br, { viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t);
const attr = async (t) => { await pg.click('#a-new'); await w(80); await kb.type(t); await w(); await kb.press('Enter'); await w(); };
try {
  await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]'); await w(400);
  await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+a'); await w(400);
  await pg.fill('#e-name', NAME); await pg.click('#e-cat'); await w(80); await kb.type('ong nhua'); await w(); await kb.press('Enter'); await w();
  await pg.evaluate(() => document.getElementById('e-addv').click()); await w();
  await attr('Đường kính (Ø)');
  await pg.fill('#v1-add', '40 50'); await pg.press('#v1-add', 'Enter'); await w(); await kb.press('Escape'); await w();
  await pg.click('#vt-k'); await w(); /* HHV-1: cột Vốn đầu ở thẻ Kho */
  ok((await pg.getByTestId('vd-h').count()) === 1, 'hàng mới vốn BQ: cột Vốn đầu (thẻ Kho)');
  await pg.click('#vt-g'); await w(); await pg.fill('#vp-0', '60000'); await pg.fill('#vp-1', '80000');
  await pg.fill('#vs-0', '5'); await pg.press('#vs-0', 'Tab'); await pg.fill('#vs-1', '3'); await pg.press('#vs-1', 'Tab');
  await pg.click('#vt-k'); await w(); await pg.fill('#vc-0', '42000'); await pg.press('#vc-0', 'Tab'); await w();
  ok(/1 loại có tồn chưa có vốn đầu/.test(await pg.getByTestId('sb-vd').innerText().catch(() => '')), 'thanh lưu nhắc 1 loại có tồn chưa có vốn đầu');
  await kb.press('Control+Enter');
  const t = await pg.waitForFunction(() => [...document.querySelectorAll('[role=status], [data-testid=toast-err]')].map((x) => x.textContent).join(' ').match(/Đã thêm.*/)?.[0], null, { timeout: 8000 }).then((h) => h.jsonValue()).catch(() => '');
  ok(/vốn đầu 1 loại/.test(t), 'lưu: báo vốn đầu 1 loại · ' + String(t).slice(0, 140)); await w(2000);
  const p = (await call('GET', 'catalog')).products.find((x) => x.name === NAME);
  ok(p && p.variants.cost?.['40'] === 42000 && p.variants.cost?.['50'] == null && p.variants.stock['40'] === 5 && p.variants.stock['50'] === 3, 'máy chủ: vốn loại Ø40 = 42.000 (vốn đầu), Ø50 chưa có vốn; tồn 5 / 3 ' + JSON.stringify([p?.variants.cost, p?.variants.stock]));
  const mv = JSON.parse(execFileSync(PY, ['manage.py', 'shell', '-c', `import json; from catalog.models import StockMove as M
print(json.dumps({m.variant.key: [str(m.qty), None if m.cost is None else int(m.cost), m.doc.why] for m in M.objects.filter(product_id=${JSON.stringify(p?.id ?? '')})}))`], { cwd: BE, env: process.env }).toString().trim().split('\n').pop());
  ok(mv['40']?.[1] === 42000 && mv['50']?.[1] == null && mv['40']?.[2] === 'Tồn khi tạo hàng', 'phiếu "Tồn khi tạo hàng": dòng Ø40 ghi vốn đầu kỳ 42.000, Ø50 trống ' + JSON.stringify(mv));
  /* lỗi người dùng báo 2026-10-31: hàng MỘT loại vốn bình quân không đặt được vốn đầu */
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+a'); await w(400);
  await pg.fill('#e-name', NAME + ' 1 loại'); await pg.click('#e-cat'); await w(80); await kb.type('ong nhua'); await w(); await kb.press('Enter'); await w();
  await pg.fill('#e-base', '60000'); await pg.fill('#e-stk', '10');
  ok(await pg.locator('#e-cost0').isVisible(), 'hàng một loại vốn BQ: có ô Vốn đầu');
  await pg.fill('#e-cost0', '45000'); await pg.press('#e-cost0', 'Tab'); await w();
  await kb.press('Control+Enter'); await w(3000);
  const p1 = (await call('GET', 'catalog')).products.find((x) => x.name === NAME + ' 1 loại');
  const m1 = JSON.parse(execFileSync(PY, ['manage.py', 'shell', '-c', `import json; from catalog.models import StockMove as M
print(json.dumps([[str(m.qty), None if m.cost is None else int(m.cost), m.doc.why] for m in M.objects.filter(product_id=${JSON.stringify(p1?.id ?? '')})]))`], { cwd: BE, env: process.env }).toString().trim().split('\n').pop());
  ok(p1 && p1.costMode !== 'cd' && m1.length === 1 && m1[0][1] === 45000 && m1[0][2] === 'Tồn khi tạo hàng', 'máy chủ: hàng một loại giữ vốn BQ, phiếu "Tồn khi tạo hàng" ghi vốn đầu 45.000 ' + JSON.stringify([p1?.costMode, m1]));
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
} catch (e) { ok(false, 'lỗi: ' + e.message); }
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
