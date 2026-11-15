/* Hỗ trợ giá v2 ("đồng ý HG-1…HG-5", 2026-10-25; DUYỆT WIREFRAME POS · Hỗ trợ giá v2), dữ liệu giả, 1440 + 390.
   Bảng 5 cột · Lần trước = giá · khung lúc bán · ngày đủ năm (n ngày trước) · SL · bill giảm % · đổi nhóm giá; Vốn lúc bán → nay; Nay cùng khung;
   Alt+→ / Alt+← các lần mua trước, bấm giá = Giá chọn; nhân viên ngoài không thấy vốn / sàn / NCC / lãi; điện thoại không cuộn ngang. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const modal = () => pg.locator('[data-modal]').last();
  const row = (i) => ev((i) => (document.querySelector(`[data-testid=pmt] tr[data-row="${i}"]`)?.innerText || '').replace(/\s+/g, ' '), i);
  const q = async (t) => { await pg.locator('#q').click(); await pg.fill('#q', t); await w(300); await kb.press('Enter'); await w(); };
  const setup = async (role) => {
    await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
    if (role) { await pg.click('button[aria-label="Mở menu chức năng"]'); await w(); await pg.selectOption('aside[aria-label="Menu chức năng"] select', role); await kb.press('Escape'); await w(); }
    await pg.locator('#q').focus(); await kb.press('F4'); await w(); await pg.fill('[aria-label="Tìm khách"]', '412'); await pg.click('text=Anh Tùng – thợ điện'); await w(400);
    for (let i = 0; i < 3 && (await pg.locator('[data-modal]').count()); i++) { await kb.press('Escape'); await w(); }
    await q('ong binh minh'); await modal().getByLabel('SL Ø21/1.6').fill('10'); await kb.press('Control+Enter'); await w();
    await q('4*keo'); await q('100*oc vit');
    for (let i = 0; i < 3 && (await pg.locator('[data-modal]').count()); i++) { await kb.press('Escape'); await w(); }
    await pg.locator('#q').focus(); await kb.press('Escape'); await pg.locator('body').click({ position: { x: 2, y: H - 60 } }); await kb.press('Alt+s'); await w(400);
  };
  await setup();
  ok(await pg.getByTestId('pmt').isVisible() && (await ev(() => [...document.querySelectorAll('[data-testid=pmt] thead th')].map((x) => x.textContent).join('|'))) === '#|Hàng · SL|Lần trước|Vốn|Nay|Giá chọn · Lãi', 'Alt+S: bảng 5 cột Hàng · SL | Lần trước | Vốn | Nay | Giá chọn · Lãi');
  const r0 = await row(0);
  ok(/35\.000 · Giá Thợ/.test(r0) && /01\/10\/2026 \(\d+ ngày trước\) · 10 cây/.test(r0) && /bill giảm 3%/.test(r0), 'Lần trước: giá · khung · ngày đủ năm (n ngày trước) · SL · bill giảm 3%: ' + r0.slice(0, 140));
  ok(/→/.test(await ev(() => document.querySelectorAll('[data-testid=pm-cost]')[0].textContent)) && /lúc bán 01\/10 → nay/.test(r0), 'Vốn: lúc bán → nay ▲▼%');
  ok(/Giá Thợ nay [\d.]+/.test(r0) && /sàn [\d.]+/.test(r0), 'Nay: cùng khung (Giá Thợ nay) + sàn');
  ok(/Sửa tay \(−4,8% so với niêm yết 23\.100\)/.test(await row(1)), 'khung Sửa tay: % so với niêm yết lúc đó');
  ok(/lần trước Lẻ, nay Thợ/.test(await row(2)), 'đổi nhóm giá: "lần trước Lẻ, nay Thợ"');
  ok(/lãi [\d,]+%/.test(r0), 'lãi nằm cạnh Giá chọn');
  /* các lần mua trước */
  await pg.locator('#pm-p-0').focus(); await kb.press('Alt+ArrowRight'); await w();
  const subs = await ev(() => [...document.querySelectorAll('[data-testid=pm-sub]')].map((x) => x.innerText.replace(/\s+/g, ' ')));
  ok(subs.length === 4 && /Sửa tay/.test(subs[1]) && /Bậc ≥ 20 · Thợ/.test(subs[2]) && /chưa rõ khung/.test(subs[3]) && /vốn lúc đó/.test(subs[0]) && /HĐ 25100107/.test(subs[0]), 'Alt+→: 4 lần mua (ngày · SL · giá · khung · vốn lúc đó · HĐ)');
  await pg.locator('[data-testid=pm-sub] [data-take="2"]').click(); await w();
  ok((await pg.inputValue('#pm-p-0')) === '34.500', 'bấm giá lần 3 → Giá chọn 34.500');
  await pg.locator('#pm-p-0').focus(); await kb.press('Alt+ArrowLeft'); await w();
  ok(!(await pg.getByTestId('pm-sub').count()), 'Alt+←: đóng các lần mua trước');
  await kb.press('Control+Enter'); await w();
  ok(await ev(() => [...document.querySelectorAll('[data-testid=line]')].some((x) => x.querySelector('[aria-label="Đơn giá"]').value === '34.500')), 'Ctrl+Enter: áp 34.500 vào dòng ống');
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không cuộn ngang trang');
  /* nhân viên ngoài */
  await setup('nv');
  ok((await ev(() => [...document.querySelectorAll('[data-testid=pmt] thead th')].map((x) => x.textContent).join('|'))) === '#|Hàng · SL|Lần trước|Nay|Giá chọn' && !/sàn|NCC|lãi|vốn lúc đó/.test(await row(0)) && await pg.getByTestId('pm-role').isVisible(), 'nhân viên ngoài: không cột Vốn, không sàn / NCC / lãi');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
