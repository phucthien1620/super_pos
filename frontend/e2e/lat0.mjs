/* Lát 0 (DUYỆT WIREFRAME Hàng hoá · Lát 0; "đồng ý T-1…T-6"), dữ liệu giả, wireframe _tests/t62.js.
   0-1 Enter xuống ô cùng cột / qua từng ô hộp Thuộc tính mới · 0-2 xoá (chưa dùng) / lưu trữ (đang dùng) + hoàn tác + khôi phục ·
   0-3 thuộc tính mới ngay trong hồ sơ hàng · 0-4 Mã SP gợi ý từ tên (≤ 8, ↓ nhận, báo trùng) · 0-5 mã SKU gọn, chuẩn hoá giá trị, trùng mã chặn.
   Thuộc tính, hàng là ví dụ. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const noH = () => ev(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.getBoundingClientRect().right <= innerWidth + 1));
  const act = () => ev(() => document.activeElement?.id || document.activeElement?.dataset.col || '');
  await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '#/hang-hoa'); await w(600);

  /* ---------- 0-5 · 0-1 bảng giá trị ---------- */
  await kb.press('Alt+2'); await w();
  await pg.click('[data-testid=tt-t] tr[data-tt="day"] td:nth-child(2)'); await w();
  ok(await pg.getAttribute('[data-testid=a-vals] tr[data-v="1.6"] [data-col=c]', 'placeholder') === '16', 'mã trong SKU gọn hiện mờ: 1.6 → 16');
  const vs = await pg.locator('[data-testid=a-vals] tr[data-v]').evaluateAll((r) => r.map((x) => x.dataset.v));
  await pg.focus(`[data-testid=a-vals] tr[data-v="${vs[0]}"] [data-col=a]`); await kb.press('Enter'); await w();
  ok(await ev((v) => document.activeElement.closest('tr')?.dataset.v === v && document.activeElement.dataset.col === 'a', vs[1]), '0-1 Enter ở Tên gọi khác → ô cùng cột dòng dưới');
  await pg.focus(`[data-testid=a-vals] tr[data-v="${vs.at(-1)}"] [data-col=c]`); await kb.press('Enter'); await w();
  ok(await act() === 'a-new', '0-1 dòng cuối Enter → ô ＋ giá trị mới');
  await pg.fill('#a-new', '1.60, 2,50'); await kb.press('Enter'); await w();
  const now = await pg.locator('[data-testid=a-vals] tr[data-v]').evaluateAll((r) => r.map((x) => x.dataset.v));
  ok(now.includes('2.5') && !now.includes('1.60') && !now.includes('2,50'), '0-5 chuẩn hoá khi thêm: 1.60 = 1.6 (đã có) · 2,50 → 2.5');
  await pg.fill('#a-new', '16'); await kb.press('Enter'); await w();
  ok(!(await pg.locator('[data-testid=a-vals] tr[data-v="16"]').count()) && /Trùng mã/.test(await toast()), '0-5 giá trị mới trùng mã (16 và 1.6) → chặn, báo');
  await pg.fill('[data-testid=a-vals] tr[data-v="2.5"] [data-col=c]', '16'); await kb.press('Enter'); await w();
  ok(/Trùng mã/.test(await toast()) && await pg.inputValue('[data-testid=a-vals] tr[data-v="2.5"] [data-col=c]') === '', 'đặt tay mã trùng giá trị khác → chặn, ô về như cũ');

  /* ---------- hộp Thuộc tính mới (Alt+A ở tab Thuộc tính) ---------- */
  await kb.press('Alt+a'); await w();
  await pg.fill('#na-lb', 'Công suất thử (W)'); await kb.press('Enter'); await w(120);
  ok(await act() === 'na-pre', '0-1 hộp mới: Enter Tên → Tiền tố');
  await pg.fill('#na-v', '5w, 8 W, 1.60, 16'); await w(); /* O-4: form đủ trường (Hậu tố, Tên gọi khác nằm giữa Tiền tố và Giá trị) */
  ok(await pg.locator('[data-testid=na-pv] input[aria-label^="Mã "]').evaluateAll((x) => x.map((i) => i.placeholder).join()) === '5,8,16,16' && /8W/.test(await pg.textContent('[data-testid=na-pv]')), 'xem trước: 5W · 8W · 1.6 · 16, mã 5 · 8 · 16 · 16');
  ok((await pg.locator('[data-testid=na-clash]').count()) === 1 && await pg.isDisabled('#na-ok'), 'trùng mã trong hộp mới → tô, THÊM khoá');
  await pg.fill('[data-testid=na-pv] input[aria-label="Mã 16"]', 'x16'); await kb.press('Enter'); await w();
  ok(await pg.isHidden('#na-ok') && /Đã thêm thuộc tính Công suất thử/.test(await toast()), 'sửa mã → hết trùng; Enter ở ô cuối = Tạo');
  const nk = await pg.locator('[data-testid=tt-t] tr[data-tt]', { hasText: 'Công suất thử' }).getAttribute('data-tt');
  ok(!!nk && await pg.inputValue('[data-testid=a-vals] tr[data-v="16"] [data-col=c]') === 'X16', 'tạo xong mở ngay; mã đặt tay in hoa: x16 → X16');

  /* ---------- 0-2 xoá / lưu trữ ---------- */
  await pg.click(`tr[data-tt="${nk}"] [data-testid=tt-del]`); await w();
  ok(!(await pg.locator(`tr[data-tt="${nk}"]`).count()), '0-2 thuộc tính chưa dùng: Xoá');
  await pg.click('[data-testid=toast-act]'); await w();
  ok((await pg.locator(`tr[data-tt="${nk}"]`).count()) === 1, '↶ Hoàn tác xoá');
  ok(!(await pg.locator('tr[data-tt="phi"] [data-testid=tt-del]').count()) && (await pg.locator('tr[data-tt="phi"] [data-testid=tt-arch]').count()) === 1, 'đang dùng: không có Xoá, có Lưu trữ');
  await pg.click('tr[data-tt="phi"] [data-testid=tt-arch]'); await w();
  ok(!(await pg.locator('tr[data-tt="phi"]').count()) && /Đã lưu trữ/.test(await toast()), 'lưu trữ: ẩn khỏi Đang dùng');
  await pg.click('[data-testid=tt-archf]'); await w();
  ok((await pg.locator('tr[data-tt="phi"] [data-testid=tt-unarch]').count()) === 1 && /\(1\)/.test(await pg.textContent('[data-testid=tt-archf]')), 'lọc Đã lưu trữ (1)');
  await pg.click('tr[data-tt="phi"] [data-testid=tt-unarch]'); await w();
  ok(!(await pg.locator('tr[data-tt="phi"]').count()) && /Đã khôi phục/.test(await toast()), 'Khôi phục');
  await pg.click('[data-testid=tt-actf]'); await w();
  ok(await noH(), 'không cuộn ngang (tab Thuộc tính)');

  /* ---------- hồ sơ hàng: 0-4 · 0-3 ---------- */
  await kb.press('Alt+1'); await w(); await kb.press('Alt+a'); await w(300);
  await pg.fill('#e-name', 'Bơm chìm thử 750W'); await w();
  const cs = await pg.locator('[data-testid=e-csug] [data-cs]').evaluateAll((x) => x.map((b) => b.dataset.cs));
  ok(cs[0] === 'BCT750' && cs.every((x) => x.length <= 8), '0-4 gợi ý Mã SP khi gõ tên (≤ 8 ký tự): ' + cs.join(' · '));
  await pg.focus('#e-code'); await kb.press('ArrowDown'); await w();
  ok(await pg.inputValue('#e-code') === 'BCT750', '↓ ở ô Mã SP trống nhận gợi ý đầu');
  await pg.fill('#e-code', 'PVC-BM'); await w();
  ok((await pg.locator('[data-testid=e-code-dup]').count()) === 1 && (await pg.locator('[data-testid=e-csug] [data-cs]').count()) > 0, 'gõ mã đã có → báo đã có + gợi ý khác');
  await pg.locator('[data-testid=e-csug] [data-cs]').first().click(); await w();
  ok(await pg.inputValue('#e-code') === 'BCT750' && await act() === 'e-code', 'bấm gợi ý → điền, con trỏ ở ô Mã SP');
  await pg.evaluate(() => document.getElementById('e-addv').click()); await w();
  await pg.click('[data-testid=e-newattr]'); await w();
  ok((await pg.locator('[data-modal]').count()) === 1 && /GẮN VÀO HÀNG/.test(await pg.textContent('#na-ok')) && await pg.locator('#e-name').count() === 1, '0-3 ＋ Thuộc tính mới mở hộp chồng trên hồ sơ');
  await pg.fill('#na-lb', 'Độ dày'); await pg.click('#na-ok'); await w();
  ok(/gần giống/.test(await pg.textContent('#na-err')) && (await pg.locator('[data-testid=na-use]').count()) === 1, 'tên gần giống thuộc tính có sẵn → nút "Dùng …"');
  await pg.fill('#na-lb', 'Cột áp thử (m)'); await pg.fill('#na-v', '10, 15'); await pg.click('#na-ok'); await w();
  ok(!(await pg.locator('[data-modal]').count()) && /Cột áp thử \(m\)/.test(await pg.textContent('[data-testid=k-attrs]')) && await pg.inputValue('#e-name') === 'Bơm chìm thử 750W', 'tạo xong tự gắn vào hàng, tên hàng còn nguyên');
  ok(await noH(), 'không cuộn ngang (hồ sơ hàng)');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
