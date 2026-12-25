/* Hồ sơ hàng v4 · đợt 1 (bản dữ liệu giả, "đồng ý T-1…T-8", 2026-10-24) · 1440 · 390:
   T-1 Thuộc tính dùng chung: hậu tố + cách một khoảng (tên loại đổi ngay ở hồ sơ), tên gọi khác của ký hiệu (phi 21 = Ø21 ở POS, Mua hàng, bảng loại),
       kiểu Số (không đổi khi đang dùng), "Bộ giá trị hay dùng";
   T-2 khai loại theo nhánh (gõ riêng nhánh, Chép từ), tối đa 3 thuộc tính, lưới đổi trục Hàng · Cột · Lọc, Bỏ lọc luôn hiện + Esc */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const D = W > 760, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 200) => pg.waitForTimeout(t);
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
  const hash = async (h) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(); await pg.evaluate((h) => { location.hash = h; }, h); await w(400); };
  const open = async (q) => { await hash('#/hang-hoa'); await pg.fill('#q', q); await w(); await pg.press('#q', 'Enter'); await w(500); if (!D) { await pg.click('#tab-loai'); await w(); } };
  const close = async () => { await kb.press('Escape'); await w(300); if (await pg.locator('[role=dialog]').count()) { await kb.press('Escape'); await w(300); } };
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* ---------- T-1 · Thuộc tính dùng chung ---------- */
  await hash('#/hang-hoa'); await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+2'); await w(300);
  await pg.click('[data-testid=tt-t] tr[data-tt="day"] td:nth-child(2)'); await w();
  await pg.fill('#a-suf', 'mm'); await pg.locator('#a-suf').press('Tab'); await w();
  ok(/Đã đổi hậu tố/.test(await toast()) && /mm$/.test(await txt('[data-testid=a-ex]')), 'Độ dày: gõ hậu tố "mm" → ví dụ tên loại có mm');
  await pg.check('#a-sp'); await w();
  ok(/\d mm$/.test(await txt('[data-testid=a-ex]')), 'tick "cách một khoảng" → "1.6 mm"');
  await pg.uncheck('#a-sp'); await w();
  ok(/Ký hiệu/.test(await txt('[data-testid=tt-t] thead')) && /…mm/.test(await txt('[data-testid=tt-t] tr[data-tt="day"]')), 'bảng thuộc tính: cột Ký hiệu hiện "…mm"');
  ok(/Bộ giá trị hay dùng/.test(await txt('#ttt-pre')), 'tab "Bộ mẫu" đổi tên "Bộ giá trị hay dùng"');
  await pg.click('#a-kind-so'); await w();
  ok(/đang dùng ở \d+ hàng: không đổi kiểu/.test(await toast()) && (await pg.getAttribute('#a-kind-chu', 'aria-checked')) === 'true', 'Độ dày đang dùng → không đổi sang kiểu Số');
  await pg.click('[data-testid=tt-t] tr[data-tt="phi"] td:nth-child(2)'); await w();
  ok((await pg.inputValue('#a-syn')) === 'phi, D', 'Ø có tên gọi khác của ký hiệu: phi, D');

  /* ---------- T-1 · tìm "phi 21" ở bảng loại, POS, Mua hàng ---------- */
  await open('ong pvc binh');
  ok(/Ø21\/1\.6mm/.test(await txt(D ? '[data-testid=v-t]' : '[data-testid=v-cards]')), 'hồ sơ ống: tên loại có hậu tố "Ø21/1.6mm"');
  await pg.fill('#v-q', 'phi 21'); await w();
  const n0 = await txt('[data-testid=v-n]');
  ok(/^\d+\/\d+ loại$/.test(n0) && await pg.evaluate((d) => [...document.querySelectorAll(d ? '[data-testid=v-t] tr[data-k]' : '[data-testid=v-cards] [data-k]')].every((r) => r.dataset.k.startsWith('21-')), D), 'bảng loại: "phi 21" → chỉ Ø21');
  await pg.locator('#v-q').press('Escape'); await w();
  ok(/^(\d+)\/\1 loại$/.test(await txt('[data-testid=v-n]')) && await pg.locator('[data-testid=v-list]').isVisible(), 'Esc ở ô Tìm loại: bỏ lọc, hồ sơ vẫn mở');
  ok(await pg.locator('#v-clr').isVisible(), 'nút "Bỏ lọc (tất cả)" luôn hiện khi chưa lọc');
  ok(await pg.evaluate((wide) => { const h = document.querySelector('[data-testid=l-head]'), t = h?.querySelector('h3'), f = h?.querySelector('[data-testid=f-bar]'); if (!t || !f || !f.contains(document.getElementById('v-clr'))) return false;
    return !wide || Math.abs(t.getBoundingClientRect().top - f.getBoundingClientRect().top) < 8; }, W >= 1024),
    'lọc gọn G-1: chip lọc + Tìm loại + Bỏ lọc cùng hàng tiêu đề Bảng loại' + (W >= 1024 ? ' (hàng chip đầu thẳng tiêu đề, nhiều chip thì xuống dòng)' : ' (màn hẹp tự xuống dòng)'));
  await pg.click('#vv-0-0'); await w(); await pg.click('#v-clr'); await w();
  ok(/^(\d+)\/\1 loại/.test(await txt('[data-testid=v-n]')), 'lọc chip → bấm Bỏ lọc → tất cả');

  /* ---------- T-2 · khai theo nhánh ---------- */
  const brN = async () => +((await txt('[data-testid=br-n]')).match(/\d+/)?.[0] ?? -1);
  ok((await pg.locator('[data-testid=br-row]').count()) >= 3, 'hàng 2 thuộc tính: khối "Khai loại" gộp, mỗi Ø một nhánh');
  const iv = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=br-row]')].findIndex((r) => /chưa khai/.test(r.textContent)));
  const i9 = iv >= 0 ? iv : 0, before = await brN();
  await pg.click('#v1-' + i9); await w();
  ok(await pg.evaluate((i) => document.activeElement?.id === 'v2-add-' + i, i9), 'bấm giá trị nhánh → con trỏ vào ô độ dày của riêng nhánh đó');
  await kb.type('1.6 2.5'); await kb.press('Enter'); await w();
  const mid = await brN();
  ok(mid === before + 2 - (iv >= 0 ? 0 : 0) || mid > before, `gõ "1.6 2.5" → thêm loại của riêng nhánh (${before} → ${mid})`);
  const j = i9 === 0 ? 1 : 0;
  const nj = await pg.evaluate((j) => document.querySelectorAll('[data-testid=br-row]')[j].querySelectorAll('[aria-label^="Bỏ "]').length, j);
  await pg.selectOption('#v2-cp-' + j, { index: 1 }); await w();
  ok(/Đã chép/.test(await toast()) && (await brN()) >= mid, 'Chép từ ▾: chép độ dày nhánh khác sang (chỉ thêm loại chưa có)');
  const b1 = await brN();
  await pg.locator('[data-testid=br-row]').nth(i9).locator('[aria-label^="Bỏ 2.5"]').click(); await w();
  ok((await brN()) === b1 - 1 && /Đã bỏ 1 loại/.test(await toast()), 'bỏ chip vừa thêm (chưa tồn) → bớt đúng 1 loại của nhánh đó');
  await pg.locator('[data-testid=br-row]').nth(0).locator('[aria-label^="Bỏ "]').first().click(); await w();
  ok(/còn tồn.*không bỏ được/.test(await toast()), 'chip của loại còn tồn → chặn, không bỏ');
  void nj;

  ok(!(await pg.locator('#k-mx').count()), 'Khai loại gộp v2: không còn Ma trận (V2-2)');
  await close();

  /* ---------- bu lông 3 thuộc tính: giới hạn ---------- */
  await open('bu long luc giac');
  ok(!(await pg.locator('#a-new').count()) && /đủ 3/.test(await txt('[data-testid=a-max]')), 'đủ 3 thuộc tính: không còn ô thêm, ghi rõ giới hạn');
  if (W === 390) ok(await noH(), '390: hồ sơ không cuộn ngang');
  await close();

  /* ---------- POS + Mua hàng: "phi 21" ---------- */
  await hash('#/'); await pg.fill('#q', 'ong phi 21'); await w(400);
  ok(await pg.locator('[data-testid=kid][data-pid=ong]').count() > 0 && await pg.evaluate(() => [...document.querySelectorAll('[data-testid=kid][data-pid=ong]')].every((x) => x.dataset.vid.startsWith('21-'))), 'POS: "ong phi 21" → ô loại con Ø21');
  await pg.fill('#q', ''); await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+n'); await w(400);
  await kb.type('binh minh'); await kb.press('Enter'); await w(); await kb.type('ong phi 21'); await w(300);
  ok(await pg.evaluate(() => { const h = [...document.querySelectorAll('[data-testid=pn-hits] [role=option]')].map((x) => x.textContent); return h.length > 0 && h.every((t) => /Ø21/.test(t)); }), 'Mua hàng: "ong phi 21" → chỉ loại Ø21');
  await close();
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
