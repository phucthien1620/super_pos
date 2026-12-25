/* Bước 9 · nhiều máy với máy chủ THẬT ("đồng ý NM-1…NM-3, NM-5", 2026-10-25; DUYỆT WIREFRAME POS · nhiều máy). Chạy qua e2e/real.sh.
   Hai trình duyệt cùng lúc: Lan (nhân viên) ở Quầy 1, Chủ ở Quầy 2.
   P18: Chủ thấy bill đang mở của Quầy 1 → Xem (chỉ đọc) → Nhận bill (Quầy 1 tự bỏ bill, báo "đã chuyển cho …") → Gửi bill trả về Quầy 1 → Lan nhận ở Đơn chờ tính tiền.
   P19: Lan sửa giá dưới sàn → Gửi xin duyệt tới Chủ → dòng "⏳ chờ duyệt" chặn thanh toán → Chủ thấy thẻ 🔔, xem bối cảnh có vốn, Duyệt mức khác + PIN → Lan bán được, máy chủ nhận mã duyệt.
   Lần hai: Chủ từ chối → dòng về giá cũ, nhãn "✖ Chủ từ chối". Phiếu chi: hộp chờ đếm ngược, duyệt xong tự lưu. Hàng là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const br = await chromium.launch(), errs = [];
const open = async (name, quay) => {
  const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  pg.on('pageerror', (e) => errs.push(name + ': ' + e.message));
  const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
  await pg.locator('[role=option]', { hasText: name }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
  await pg.waitForSelector('[data-pid]'); await w(500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  /* đặt tên máy ở Các quầy */
  await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+w'); await w(); await pg.fill('[data-testid=mm-quay]', quay); await pg.press('[data-testid=mm-quay]', 'Enter'); await w(); await kb.press('Escape'); await w();
  return { pg, kb, w, toast: async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ') };
};
const until = async (f, ms = 12000) => { const t = Date.now(); for (;;) { const v = await f(); if (v || Date.now() - t > ms) return v; await new Promise((r) => setTimeout(r, 400)); } };
const lines = (pg) => pg.evaluate(() => [...document.querySelectorAll('[data-testid=line] [data-testid=ln-name]')].map((x) => x.textContent));
try {
  const L = await open('Lan', 'Quầy 1'), C = await open('Chủ', 'Quầy 2');
  /* ---------- P18 Xem · Nhận bill ---------- */
  await L.pg.locator('#q').click(); await L.pg.fill('#q', '2*keo'); await L.w(); await L.kb.press('Enter'); await L.w(1500);
  await C.pg.locator('body').click({ position: { x: 2, y: 860 } }); await C.kb.press('Alt+w'); await C.w();
  await C.pg.getByRole('tab', { name: /Bill đang mở ở máy khác/ }).click();
  const row = await until(async () => { const t = await C.pg.getByTestId('mm-list').innerText(); return /Quầy 1 · B\d+.*Lan/s.test(t) && /Keo|1 dòng/.test(t) ? t : ''; });
  ok(!!row, 'Chủ (Quầy 2) · Alt+W › Bill đang mở ở máy khác: thấy bill Quầy 1 của Lan');
  const q1 = C.pg.locator('[data-testid=mm-list] [data-bid]', { hasText: 'Quầy 1' }).first(); /* các bộ trước có thể để lại bill của máy khác */
  await q1.getByTestId('mm-view').click(); await C.w();
  ok(/chỉ đọc/.test(await C.pg.locator('[data-modal]').last().innerText()) && /Keo dán ống/.test(await C.pg.getByTestId('view-bill').innerText()), 'Xem: bill máy khác chỉ đọc, có hàng');
  await C.pg.getByRole('button', { name: 'NHẬN BILL VỀ MÁY NÀY' }).click(); await C.w(800);
  ok((await lines(C.pg)).some((x) => /Keo dán ống/.test(x)) && /Đã nhận bill Quầy 1/.test(await C.toast()), 'Nhận bill: giỏ Chủ có bill của Quầy 1');
  const gone = await until(async () => /đã chuyển cho Chủ · Quầy 2/.test(await L.toast()) && !(await lines(L.pg)).some((x) => /Keo/.test(x)));
  ok(gone, 'Quầy 1 tự bỏ bill, báo "B… đã chuyển cho Chủ · Quầy 2"');
  await L.w(2500);
  ok(!(await call('GET', 'drafts')).filter((d) => d.id.startsWith('pos-bills-')).some((d) => d.quay === 'Quầy 1' && (d.data.bills || []).some((b) => b.lines.length)), 'máy chủ: kho nháp Quầy 1 không còn bill đã chuyển (Quầy 1 ghi lại cũng không có)');
  /* ---------- P18 Gửi bill ---------- */
  await C.pg.locator('[data-testid=b-more]').click(); await C.pg.getByTestId('b-send').click(); await C.w(600);
  await until(async () => /Quầy 1/.test(await C.pg.getByTestId('send').innerText()));
  await C.pg.locator('[data-testid=send-to] label', { hasText: 'Quầy 1' }).click(); await C.pg.fill('#snd-msg', 'khách áo xanh'); await C.pg.getByRole('button', { name: 'GỬI BILL' }).click(); await C.w(600);
  ok(/Đã gửi B\d+ sang Quầy 1/.test(await C.toast()) && !(await lines(C.pg)).some((x) => /Keo/.test(x)), 'Gửi bill sang Quầy 1: bill rời máy Chủ');
  const badge = await until(async () => /1/.test(await L.pg.getByTestId('b-mm').innerText()));
  ok(badge, 'Quầy 1: nút Các quầy có số 1 (đơn chờ tính tiền)');
  await L.pg.click('[data-testid=b-mm]'); await L.w();
  ok(/khách áo xanh/.test(await L.pg.getByTestId('mm-list').innerText()), 'Đơn chờ tính tiền: bill gửi từ Chủ · Quầy 2, lời nhắn');
  await L.pg.getByTestId('mm-list').focus(); await L.kb.press('Enter'); await L.w(800);
  ok((await lines(L.pg)).some((x) => /Keo dán ống/.test(x)), 'Enter: Lan nhận bill về giỏ');
  /* ---------- P19 xin duyệt từ xa · duyệt mức khác ---------- */
  const setPrice = async (v) => { const p = L.pg.locator('[data-testid=line] [aria-label="Đơn giá"]').first(); await p.fill(v); await p.press('Enter'); await L.w(); };
  await setPrice('20.000');
  await L.pg.getByTestId('pin-send').click(); await L.w();
  await until(async () => /Chủ/.test(await L.pg.getByTestId('rq-to').innerText()));
  await L.pg.fill('#rq-msg', 'khách quen'); await L.pg.click('#rq-go'); await L.w(800);
  ok(await L.pg.getByTestId('ln-req').isVisible() && /chờ Chủ duyệt/.test(await L.pg.getByTestId('ln-req').innerText()), 'Lan gửi xin duyệt: hộp đóng, dòng "⏳ chờ Chủ duyệt"');
  ok(/1 dòng chờ duyệt từ xa/.test(await L.pg.locator('[data-testid=nhac] [data-lv=bad]').first().innerText()) && /Chưa thanh toán được/.test(await L.pg.locator('body').innerText()), 'dòng chờ duyệt chặn thanh toán (dải Nhắc POS-21: "1 dòng chờ duyệt từ xa")');
  const card = await until(async () => (await C.pg.getByTestId('rqc').count()) && /Giá dưới sàn/.test(await C.pg.getByTestId('rqc').innerText()));
  ok(card, 'Chủ: thẻ 🔔 Xin duyệt từ xa · Giá dưới sàn');
  await C.pg.getByTestId('rqc-open').click(); await C.w();
  const ctx = await C.pg.getByTestId('apv-ctx').innerText();
  ok(/Vốn/.test(ctx) && /Lãi nếu duyệt/.test(ctx) && /khách quen/.test(await C.pg.getByTestId('apv').innerText()), 'hộp duyệt: đủ bối cảnh (vốn, lãi), lời nhắn');
  await C.pg.getByRole('radio', { name: /Duyệt mức khác/ }).click(); await C.pg.fill('#apv-val', '21000'); await C.pg.fill('#apv-pin', '204816'); await C.pg.press('#apv-pin', 'Enter'); await C.w(800);
  ok(/Đã duyệt mức 21\.000đ/.test(await C.toast()), 'Chủ duyệt mức 21.000 bằng PIN của mình');
  const done = await until(async () => !(await L.pg.getByTestId('ln-req').count()) && (await L.pg.locator('[data-testid=line] [aria-label="Đơn giá"]').first().inputValue()) === '21.000');
  ok(done && /Chủ duyệt mức 21\.000đ/.test(await L.toast()), 'Lan: dòng nhận giá 21.000, hết chờ');
  await L.pg.locator('#q').focus(); await L.kb.press('F9'); await L.pg.waitForSelector('#py-ok'); await L.pg.click('#py-ok'); await L.w(2000);
  ok(!(await L.pg.getByTestId('pay-err').count()), 'thanh toán không báo lỗi');
  while (await L.pg.locator('[data-modal]').count()) { await L.kb.press('Escape'); await L.w(); }
  const invs = await call('GET', 'sales/invoices?days=1'), all = Array.isArray(invs) ? invs : invs.invoices ?? invs.list ?? [];
  ok(all.some((x) => (x.lines || []).some((l) => l.pid === 'keo' && l.qty === 2 && l.total === 42000)), 'máy chủ nhận HĐ keo 2 × 21.000 (dưới sàn 22.000) bằng mã duyệt từ xa');
  /* ---------- P19 từ chối ---------- */
  await L.pg.locator('#q').click(); await L.pg.fill('#q', '1*keo'); await L.w(); await L.kb.press('Enter'); await L.w();
  const p0 = await L.pg.locator('[data-testid=line] [aria-label="Đơn giá"]').first().inputValue();
  await setPrice('19.000'); await L.pg.getByTestId('pin-send').click(); await L.w(); await until(async () => /Chủ/.test(await L.pg.getByTestId('rq-to').innerText())); await L.pg.click('#rq-go'); await L.w(500);
  await until(async () => (await C.pg.getByTestId('rqc').count()) > 0); await C.pg.getByTestId('rqc-open').click(); await C.w();
  await C.pg.getByRole('radio', { name: /Từ chối/ }).click(); await C.pg.fill('#apv-why', 'dưới vốn'); await C.pg.fill('#apv-pin', '204816'); await C.pg.press('#apv-pin', 'Enter'); await C.w(500);
  const rej = await until(async () => (await L.pg.getByTestId('ln-rej').count()) && /Chủ từ chối: dưới vốn/.test(await L.pg.getByTestId('ln-rej').innerText()));
  ok(rej && (await L.pg.locator('[data-testid=line] [aria-label="Đơn giá"]').first().inputValue()) === p0, 'Chủ từ chối: dòng về giá cũ (' + p0 + '), nhãn "✖ Chủ từ chối: dưới vốn · Gửi lại"');
  /* ---------- P19 việc khác (phiếu chi): hộp chờ đếm ngược, duyệt xong tự lưu tiếp ---------- */
  while (await L.pg.locator('[data-modal]').count()) { await L.kb.press('Escape'); await L.w(); }
  await L.pg.locator('body').click({ position: { x: 2, y: 860 } }); await L.kb.press('Alt+t'); await L.w();
  await L.pg.getByRole('radio', { name: 'Phiếu CHI' }).click(); await L.pg.locator('[data-testid=cs-cat] button').first().click();
  await L.pg.fill('#cs-amt', '50.000'); await L.pg.getByTestId('cs-ok').click(); await L.w();
  await L.pg.getByTestId('pin-send').click(); await until(async () => /Chủ/.test(await L.pg.getByTestId('rq-to').innerText())); await L.pg.click('#rq-go'); await L.w(500);
  ok(await L.pg.getByTestId('pin-wait').isVisible() && /Đang chờ Chủ duyệt · còn \d:\d\d/.test(await L.pg.getByTestId('pin-wait').innerText()), 'phiếu chi: hộp "⏳ Đang chờ Chủ duyệt · còn m:ss"');
  await until(async () => (await C.pg.getByTestId('rqc').count()) > 0); await C.pg.getByTestId('rqc-open').click(); await C.w();
  ok(/Phiếu chi/.test(await C.pg.locator('[data-modal]').last().innerText()), 'Chủ: yêu cầu Phiếu chi');
  await C.pg.fill('#apv-pin', '204816'); await C.pg.press('#apv-pin', 'Enter'); await C.w(500);
  const saved = await until(async () => !(await L.pg.getByTestId('pin-wait').count()) && /50\.000/.test(await L.pg.getByTestId('cs-list').innerText().catch(() => '')));
  ok(saved && /Đã lưu PC\d+ .*50\.000đ/.test(await L.toast()), 'duyệt xong: hộp chờ tự đóng, phiếu chi 50.000 tự lưu tiếp (PC…)');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
} finally {
  await br.close();
}
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
