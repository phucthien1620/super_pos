/* GH G3 hỏi khi tạo hàng mới ("đồng ý G3-1…G3-5", wireframe gop-hang.html mục 4), dữ liệu giả, 1440 · 390:
   POS › Hàng mới: tên giống Ống PVC Bình Minh → Thêm thành loại (giá lẻ + tồn đang gõ, vào giỏ) · loại có sẵn → Dùng loại có sẵn · Vẫn tạo hàng riêng
   · Hàng hoá › Hàng mới → Thêm thành loại mở hồ sơ hàng đó có loại mới · Dùng loại có sẵn · Nhập hàng: không ra hàng → "Thêm thành loại … và nhập" (Enter). */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const w = (t = 300) => pg.waitForTimeout(t), kb = pg.keyboard, ev = (f, a) => pg.evaluate(f, a), txt = (s) => pg.locator(s).first().innerText();
  const ong = () => ev(() => JSON.parse(JSON.stringify(window.__spos.products.find((x) => x.id === 'ong').variants)));
  const lines = () => ev(() => [...document.querySelectorAll('[data-testid=line]')].map((x) => x.textContent).join(' | '));
  const blur = () => ev(() => document.activeElement?.blur());
  const newPos = async (n) => { await pg.getByRole('button', { name: 'Hàng mới' }).first().click(); await w(); await pg.fill('#np-name', n); await w(); };
  try {
    await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
    /* POS */
    await newPos('ống bm phi 114 dày 1.8');
    ok(/Thêm thành loại\s+Ø114\/1\.8 của\s+Ống PVC Bình Minh/.test(await txt('[data-testid=nw-ask]')), 'POS › Hàng mới: "Thêm thành loại Ø114/1.8 của Ống PVC Bình Minh?"');
    await pg.click('#nw-add'); await w();
    ok(/gõ giá lẻ cho loại mới/.test(await txt('[role=alert]')), 'chưa gõ giá lẻ → báo "gõ giá lẻ cho loại mới"');
    await pg.fill('#np-price', '99000'); await pg.fill('#np-stock', '5'); await pg.click('#nw-add'); await w(500);
    let v = await ong();
    ok(v.price['114-1.8'] === 99000 && v.stock['114-1.8'] === 5 && v.attrs[0].values.includes('114') && !(await pg.locator('#np-name').count()), 'Thêm thành loại: Ø114/1.8 giá 99.000, tồn 5 (phiếu), giá trị 114 vào thuộc tính, hộp đóng');
    ok(/Ống PVC Bình Minh/.test(await lines()) && /114/.test(await lines()), 'loại mới vào giỏ');
    await newPos('ống bình minh 21 dày 1.6');
    ok(/Đã có loại\s+Ø21\/1\.6/.test(await txt('[data-testid=nw-ask]')), 'tên trùng loại có sẵn → "Đã có loại Ø21/1.6 … (tồn n)"');
    await pg.click('#nw-open'); await w(400);
    ok(/21\/1\.6|Ø21/.test(await lines()) && !(await pg.locator('#np-name').count()), 'Dùng loại có sẵn → vào giỏ, hộp đóng');
    await newPos('ống bm phi 140 dày 2.1');
    await pg.click('#nw-own'); await w();
    ok(!(await pg.getByTestId('nw-ask').count()) && (await pg.inputValue('#np-name')) === 'ống bm phi 140 dày 2.1', 'Vẫn tạo hàng riêng → ẩn khung hỏi, giữ tên đã gõ');
    await kb.press('Escape'); await w();
    /* Hàng hoá */
    await ev(() => { location.hash = '#/hang-hoa'; }); await w(900); await blur(); await kb.press('Alt+a'); await w(400);
    await pg.fill('#e-name', 'ong bm phi 160 day 1.8'); await w();
    ok(/Thêm thành loại\s+Ø160\/1\.8/.test(await txt('[data-testid=nw-ask]')), 'Hàng hoá › Hàng mới: hỏi Thêm thành loại Ø160/1.8 (gõ không dấu)');
    await pg.click('#nw-add'); await w(600);
    ok((await pg.inputValue('#e-name')) === 'Ống PVC Bình Minh' && /160/.test(await pg.locator('body').innerText()), 'Thêm thành loại → mở hồ sơ Ống PVC Bình Minh, loại Ø160/1.8 thêm sẵn (gõ giá rồi lưu)');
    ok((await ong()).price['160-1.8'] === undefined, 'chưa lưu hồ sơ thì danh mục chưa đổi');
    await kb.press('Escape'); await w(500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    if (await pg.locator('#e-name').count()) { await kb.press('Escape'); await w(500); }
    await blur(); await kb.press('Alt+a'); await w(400);
    await pg.fill('#e-name', 'Ống BM phi 34 dày 1.8'); await w();
    await pg.click('#nw-open'); await w(600);
    ok((await pg.inputValue('#e-name')) === 'Ống PVC Bình Minh', 'Dùng loại có sẵn → mở hồ sơ hàng đó');
    await kb.press('Escape'); await w(500);
    /* Nhập hàng */
    await ev(() => { location.hash = '#/mua-hang'; }); await w(600); await blur(); await kb.press('n'); await w(500);
    await kb.press('Enter'); await w(); await pg.fill('#pn-place', 'Chợ'); await kb.press('Enter'); await w();
    await pg.fill('#pn-f', 'ống bm phi 200 dày 1.8'); await w(400);
    ok(/Thêm thành loại\s+Ø200\/1\.8 của\s+Ống PVC Bình Minh và nhập/.test(await txt('#pn-ask')), 'Nhập hàng: không ra hàng → "Thêm thành loại Ø200/1.8 … và nhập"');
    { const n = await pg.locator('[data-testid=pn-hits] [role=option]').count(); for (let j = 1; j < n; j++) await pg.locator('#pn-f').press('ArrowDown'); } /* dòng hỏi đứng cuối (có kết quả gần giống thì ↓ tới) */
    ok((await pg.locator('#pn-ask').getAttribute('aria-selected')) === 'true', 'dòng hỏi được chọn (↓ tới khi có kết quả gần giống)');
    await pg.locator('#pn-f').press('Enter'); await w(400);
    ok(await pg.locator('#ask-p').evaluate((x) => x === document.activeElement), 'Enter → popup hỏi giá lẻ (mọi loại phải có giá lẻ), con trỏ ở ô giá');
    await kb.type('55000'); await kb.press('Enter'); await w(500);
    v = await ong();
    ok(v.price['200-1.8'] === 55000 && (await pg.locator('[id^=pn-q-]').count()) === 1, 'Enter → loại mới giá lẻ 55.000 + dòng vào phiếu nhập');
    ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  } catch (e) { ok(false, 'lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + `/g3-${W}.png` }).catch(() => {}); }
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
