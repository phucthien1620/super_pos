/* IN-C3 đầu phiếu (địa chỉ, "ĐT:" tách dòng) · IN-C4 tên cửa hàng to hơn tên phiếu, phông Lexend mặc định, chọn thử phông · IN-C5 ngày / SĐT không ngắt giữa chừng
   (dữ liệu giả; "đồng ý IN-C3, IN-C4, IN-C5"). Lệnh in gửi kèm phông: e2e/in3-real.mjs. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const w = (t = 250) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const pick = async (t) => { const x = pg.locator(`[data-t="${t}"]`); await x.scrollIntoViewIfNeeded(); await x.click(); await w(); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]'); await pg.goto(URL + '#/mau-in'); await w(500);
  await pick('Bill khách');
  const r = await ev(() => { const p = document.querySelector('[data-testid=previews] .prt-K80'); const fs = (s) => parseFloat(getComputedStyle(p.querySelector(s)).fontSize); return { nm: fs('.prt-nm'), tt: fs('.prt-tt'), ff: getComputedStyle(p).fontFamily, f: p.dataset.font }; });
  ok(r.nm > r.tt, `${W}: tên cửa hàng ${r.nm}px > tên phiếu ${r.tt}px`);
  ok(r.f === 'Lexend' && /Lexend/.test(r.ff) && await ev(async () => { await document.fonts.ready; return document.fonts.check('12px Lexend', 'Ắ ợ'); }), `${W}: chưa chọn phông → Lexend (đã nạp, có dấu tiếng Việt)`);
  ok(await ev(() => { const p = document.querySelector('[data-testid=previews] .prt-K80'); const a = p.querySelector('[data-testid=prt-addr]'), t = p.querySelector('[data-testid=prt-tel]'); return !!a && !!t && /^ĐT: /.test(t.textContent) && a.getBoundingClientRect().bottom <= t.getBoundingClientRect().top + 1; }), `${W}: IN-C3 địa chỉ một dòng, "ĐT:" một dòng`);
  /* IN-C5 */
  await pick('Báo giá');
  ok(await ev(() => [...document.querySelectorAll('[data-testid=previews] .prt-no')].every((x) => /đến 14\/10/.test(x.textContent))), `${W}: báo giá "hiệu lực đến 14/10" giữ liền`);
  await pick('Phiếu lương');
  ok(await ev(() => [...document.querySelectorAll('[data-testid=previews] .prt-no')].every((x) => /Kỳ 06\/08 → 05\/09 âm/.test(x.textContent))), `${W}: phiếu lương "Kỳ 06/08 → 05/09 âm" giữ liền`);
  await pick('Bill tạm (phiếu tạm tính)');
  ok(await ev(() => [...document.querySelectorAll('[data-testid=previews] .prt-no')].every((x) => !/\d{2}\/\d{2}\/\d{4} \d/.test(x.textContent))), `${W}: in tạm: ngày + giờ giữ liền`);
  /* IN-C4 chọn phông + IN-C3 nhiều SĐT */
  await pick('shop');
  ok(await pg.locator('[data-testid=shop-font] [role=radio]').count() === 5 && await pg.locator('[data-testid=shop-font] [aria-checked=true]').getAttribute('data-font') === 'Lexend', `${W}: 5 phông, đang chọn Lexend`);
  ok(await ev(() => [...document.querySelectorAll('[data-testid=shop-font] [role=radio]')].every((b) => b.getBoundingClientRect().height >= 44 && (!b.dataset.font || getComputedStyle(b).fontFamily.includes(b.dataset.font)))), `${W}: mỗi nút viết bằng chính phông đó, cao ≥ 44px`);
  await pg.locator('[data-font=Tahoma]').click(); await w();
  ok(/Tahoma/.test(await pg.locator('[data-pv=K80] .prt').evaluate((e) => getComputedStyle(e).fontFamily)), `${W}: bấm Tahoma → xem trước đổi ngay`);
  ok(await pg.locator('#s-phone').getAttribute('maxlength') === '60', `${W}: ô SĐT 60 ký tự`);
  await pg.fill('#s-phone', '0900 000 000, 0918 333 444 - 028 3812 3456'); await w();
  const tel = await ev(() => { const t = document.querySelector('[data-pv=K80] [data-testid=prt-tel]'); return { t: t.textContent, one: [...t.querySelectorAll('.nw')].every((x) => x.getClientRects().length === 1) }; });
  ok(tel.t === 'ĐT: 0900 000 000 · 0918 333 444 · 028 3812 3456' && tel.one, `${W}: nhiều SĐT nối " · ", không số nào bị cắt`);
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
  ok(!errs.length, `${W}: không lỗi JS ` + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
