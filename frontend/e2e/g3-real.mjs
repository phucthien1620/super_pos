/* GH G3 hỏi khi tạo hàng mới với MÁY CHỦ THẬT ("đồng ý G3-1…G3-5"). Chạy qua e2e/real.sh. Chủ 1440 · 390 + Nhân viên.
   POS › Hàng mới "ống bm phi N" → Thêm thành loại ØN của Ống PVC Bình Minh (giá + tồn) → máy chủ có loại, tồn qua phiếu, tải lại đúng
   · Nhập hàng: không ra hàng → Enter "Thêm thành loại … và nhập" → máy chủ có loại chưa có giá lẻ · Nhân viên: chỉ báo, không có nút thêm. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, D0 = 100 + (T % 290) * 3; /* Ø 3 chữ số */
const ong = async () => (await call('GET', 'catalog')).products.find((p) => p.id === 'ong').variants;
const br = await chromium.launch(), errs = [];
const login = async (pg, who, hash) => {
  const kb = pg.keyboard;
  await pg.goto(BASE + hash); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(200); }
};
for (const [i, [W, H]] of [[1440, 900], [390, 844]].entries()) {
  const pg = await (await br.newContext({ viewport: { width: W, height: H } })).newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t), txt = (s) => pg.locator(s).first().innerText();
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const D = String(D0 + i), E = String(D0 + i + 2);
  /* bộ chạy trước có thể đã khai thêm thuộc tính cho Ống PVC Bình Minh: tên gõ phải đủ mọi thuộc tính (thiếu thì máy cố ý không hỏi) */
  const at = (await ong()).attrs, rest = at.slice(1).map((a) => a.values[0]), nm = (x) => [`ống bm phi ${x}`, ...rest].join(' '), K = (x) => [x, ...rest].join('-');
  if (!i) console.log('  thuộc tính Ống PVC Bình Minh: ' + at.map((a) => a.label + ' [' + a.values.slice(0, 4).join(', ') + ']').join(' × '));
  try {
    await login(pg, 'Chủ', '#/');
    await pg.getByRole('button', { name: 'Hàng mới' }).first().click(); await w();
    await pg.fill('#np-name', nm(D)); await w();
    ok(new RegExp(`Thêm thành loại\\s+Ø${D}\\S* của\\s+Ống PVC Bình Minh`).test(await txt('[data-testid=nw-ask]')), W + ` POS › Hàng mới: hỏi Thêm thành loại Ø${D} của Ống PVC Bình Minh`);
    await pg.fill('#np-price', '45000'); await pg.fill('#np-stock', '3'); await pg.click('#nw-add'); await w(2500);
    let v = await ong();
    ok(v.price[K(D)] === 45000 && v.stock[K(D)] === 3 && v.attrs[0].values.includes(D), W + ` máy chủ: loại Ø${D} giá 45.000, tồn 3 (phiếu), giá trị ${D} vào thuộc tính`);
    ok(new RegExp(D).test(await pg.evaluate(() => [...document.querySelectorAll('[data-testid=line]')].map((x) => x.textContent).join(' '))), W + ' loại mới vào giỏ');
    await pg.reload(); await w(2000); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    ok((await ong()).price[K(D)] === 45000, W + ' tải lại: vẫn đúng');
    /* Nhập hàng */
    await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await w(1000); await pg.evaluate(() => document.activeElement?.blur()); await kb.press('n'); await w(800);
    if (await pg.getByRole('button', { name: 'LẬP MỚI' }).count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await w(600); } /* nháp dùng chung của lượt trước */
    if (await pg.locator('#pn-sup').count()) { await kb.press('Enter'); await w(); await pg.fill('#pn-place', 'Chợ'); await kb.press('Enter'); await w(); }
    await pg.fill('#pn-f', nm(E)); await w(600);
    ok(/và nhập/.test(await txt('#pn-ask')), W + ` Nhập hàng: "Thêm thành loại Ø${E} … và nhập"`);
    { const n = await pg.locator('[data-testid=pn-hits] [role=option]:not(#pn-new)').count(); for (let j = 1; j < n; j++) await pg.locator('#pn-f').press('ArrowDown'); } /* dòng hỏi đứng trước dòng "+ Tạo hàng mới" (MH-14) (có kết quả gần giống thì ↓ tới) */
    ok((await pg.locator('#pn-ask').getAttribute('aria-selected')) === 'true', W + ' dòng hỏi được chọn (↓ tới khi có kết quả gần giống)');
    await pg.locator('#pn-f').press('Enter'); await w(600);
    await pg.fill('#ask-p', '52000'); await pg.locator('#ask-p').press('Enter'); await w(2500);
    v = await ong();
    ok(v.price[K(E)] === 52000 && (await pg.locator('[id^=pn-q-]').count()) >= 1, W + ` Enter → giá lẻ 52.000 (popup) → máy chủ có loại Ø${E}, dòng vào phiếu`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), W + ' không tràn ngang');
  } catch (e) { ok(false, W + ' lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + `/g3-real-${W}.png` }).catch(() => {}); }
}
{
  const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await login(pg, 'Lan', '#/');
  await pg.getByRole('button', { name: 'Hàng mới' }).first().click(); await pg.waitForTimeout(400);
  await pg.fill('#np-name', [`ống bm phi ${D0 + 5}`, ...(await ong()).attrs.slice(1).map((a) => a.values[0])].join(' ')); await pg.waitForTimeout(400);
  ok(/Nhờ Chủ \/ Người nhà/.test(await pg.getByTestId('nw-ask').innerText()) && !(await pg.locator('#nw-add').count()), 'Nhân viên: khung hỏi chỉ báo "Nhờ Chủ / Người nhà thêm loại", không có nút thêm');
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
