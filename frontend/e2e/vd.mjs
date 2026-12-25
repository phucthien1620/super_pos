/* Vốn đầu (DUYỆT WIREFRAME Hàng hoá · Vốn đầu, "đồng ý VD-1…VD-4"), dữ liệu giả, 1440 · 390:
   hàng mới vốn bình quân: cột "Vốn đầu" cạnh Tồn (← → đi qua), Điền "Vốn đầu", thanh lưu nhắc "n loại có tồn chưa có vốn đầu" (vẫn lưu được),
   lưu báo "vốn đầu n loại"; mở lại (hàng đã có) không còn cột; 390: ô Vốn đầu trong Chi tiết loại. Máy chủ: vd-real.mjs. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const D = W > 760, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 200) => pg.waitForTimeout(t), act = () => pg.evaluate(() => document.activeElement?.id ?? '');
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const hash = async (h) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(); await pg.evaluate((h) => { location.hash = h; }, h); await w(400); };
  const attr = async (t) => { await pg.click('#a-new'); await w(80); await kb.type(t); await w(); await kb.press('Enter'); await w(); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  await hash('#/hang-hoa'); await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+a'); await w(300);
  const NAME = 'Dây thử vốn đầu ' + W;
  await pg.fill('#e-name', NAME); await pg.click('#e-cat'); await w(80); await kb.type('day'); await w(); await kb.press('Enter'); await w();
  await pg.evaluate(() => document.getElementById('e-addv').click()); await w(); if (!D) { await pg.click('#tab-loai'); await w(); }
  await attr('Loại');
  await pg.fill('#v1-add', 'Trơn Răng'); await pg.press('#v1-add', 'Enter'); await w(); await kb.press('Escape'); await w();
  const ks = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=v-t] tr[data-k], [data-testid=v-cards] [data-k]')].map((r) => r.dataset.k));
  ok(ks.length >= 2, 'hàng mới 2 loại ' + JSON.stringify(ks));
  if (D) {
    ok((await pg.getByTestId('vd-h').count()) === 1 && /Vốn đầu/.test(await pg.getByTestId('vd-h').innerText()) && (await pg.locator('#fill-f option', { hasText: 'Vốn đầu' }).count()) === 1, 'hàng mới vốn BQ: cột "Vốn đầu", Điền có mục "Vốn đầu"');
    await pg.fill('#vp-0', '20000'); await pg.fill('#vp-1', '25000');
    await pg.fill('#vs-0', '5'); await pg.press('#vs-0', 'Tab'); await w();
    ok(/1 loại có tồn chưa có vốn đầu/.test(await pg.getByTestId('sb-vd').innerText().catch(() => '')) && (await pg.getAttribute('#vc-0', 'placeholder')) === 'chưa có', 'gõ tồn chưa có vốn: thanh lưu "⚠ 1 loại có tồn chưa có vốn đầu", ô ghi "chưa có"');
    await pg.focus('#vp-0'); await pg.evaluate(() => { const x = document.getElementById('vp-0'); x.setSelectionRange(x.value.length, x.value.length); }); await kb.press('ArrowRight'); await w();
    ok((await act()) === 'vc-0', '→ từ Giá lẻ sang ô Vốn đầu');
    await kb.type('12000'); await kb.press('Tab'); await w();
    ok(!(await pg.getByTestId('sb-vd').count()), 'gõ vốn đầu: hết nhắc');
    await pg.selectOption('#fill-f', 'v'); await pg.fill('#fill-v', '11000'); await pg.click('#fill-b'); await w();
    ok(/Đã điền Vốn đầu cho 2 loại/.test(await toast()) && (await pg.inputValue('#vc-1')) !== '', 'Điền "Vốn đầu" 2 loại (ô vốn hiện mã chữ P23)');
    await pg.fill('#vc-1', ''); await pg.press('#vc-1', 'Tab'); await pg.fill('#vs-1', '3'); await pg.press('#vs-1', 'Tab'); await w();
    ok((await pg.getByTestId('sb-vd').count()) === 1, 'loại 2 có tồn, xoá vốn: nhắc lại 1 loại');
  } else {
    await pg.click('#cx-0'); await w();
    ok((await pg.locator('#m0-vd').count()) === 1 && /Vốn đầu/.test(await pg.locator('label[for=m0-vd]').innerText()), '390: Chi tiết loại có ô "Vốn đầu"');
    await pg.fill('#m0-p', '20000'); await pg.fill('#m0-vd', '12000'); await pg.press('#m0-vd', 'Tab');
    await pg.click('#cx-1'); await w(); await pg.fill('#m1-p', '25000'); await w();
    await pg.fill('#m0-st', '5'); await pg.press('#m0-st', 'Tab'); await w();
  }
  await kb.press('Control+Enter'); await w(600);
  const t = await toast();
  ok(/Đã thêm Dây thử vốn đầu/.test(t) && (!D || /vốn đầu 1 loại/.test(t)), 'lưu được (còn loại chưa có vốn đầu vẫn lưu) · báo vốn đầu: ' + t.slice(0, 160));
  /* mở lại: hàng đã có → không còn cột Vốn đầu */
  await hash('#/hang-hoa'); await pg.fill('#q', NAME); await w(300); await pg.press('#q', 'Enter'); await w(600); if (!D) { await pg.click('#tab-loai').catch(() => {}); await w(); }
  ok(!(await pg.getByTestId('vd-h').count()) && !(await pg.locator('#m0-vd').count()), 'mở lại hàng đã lưu: không còn cột / ô Vốn đầu');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
