/* F1 Tài chính · Sổ quỹ với MÁY CHỦ THẬT ("đồng ý SQ-1…SQ-4"). Chạy qua e2e/real.sh. 1440 + 390.
   3 thẻ số dư · đầu kỳ + thu − chi = cuối kỳ = tiền mặt + ngân hàng · lọc quỹ có số dư chạy · tìm không dấu · Phiếu chi (Alt+C) · Chuyển quỹ (Alt+Q, tổng không đổi)
   · CK chờ Đã về → ngân hàng · Xuất Excel (Chủ) · In sổ A4 · nhân viên ngoài không vào. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
await call('POST', 'cash', { kind: 'thu', cat: 'Số dư đầu kỳ', amt: 3000000, how: 'Tiền mặt', note: 'e2e sq' });
const inv = await call('POST', 'sales/invoices', { uid: 'sq-ck-' + Date.now(), cid: 'walk', group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: { ck: 24000 }, ckWait: true, discount: { type: 'vnd', val: 0 } });
const CKNO = inv.no;
const num = (s) => +String(s).replace(/[^\d-]/g, '');
const br = await chromium.launch();
for (const W of [1440, 390]) {
  const pg = await br.newPage({ viewport: { width: W, height: 900 } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t), toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const card = async (a) => num(await pg.locator(`[data-testid=sq-cards] [data-acc=${a}] b`).innerText());
  const sum = async () => ({ b0: num(await pg.locator('[data-testid=sq-b0]').innerText()), i: num(await pg.locator('[data-testid=sq-in]').innerText()), o: num(await pg.locator('[data-testid=sq-out]').innerText()), b1: num(await pg.locator('[data-testid=sq-b1]').innerText()) });
  const login = async (who) => { await pg.goto(BASE + '#/so-quy'); await pg.waitForSelector('[data-testid=login]'); await w(); await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  try {
    await login('Chủ'); await pg.waitForSelector('[data-testid=sq-sum] [data-testid=sq-b1]', { timeout: 10000 });
    let s = await sum();
    ok((await pg.locator('[data-testid=sq-cards] [data-acc]').count()) === 3 && s.b0 + s.i - s.o === s.b1 && s.b1 === (await card('tm')) + (await card('nh')), W + ' Hôm nay: 3 thẻ · đầu kỳ + thu − chi = cuối kỳ = tiền mặt + ngân hàng ' + JSON.stringify(s));
    if (W > 640) ok((await pg.locator(`[data-testid=sq-ck] [data-ck="${CKNO}"]`).count()) === 1 && (await pg.getByTestId('sq-ckin').count()) === 1, W + ' CK chờ: ' + CKNO + ' trong khối đối soát, chân bảng ghi "CK chờ trong kỳ (chưa tính)"');
    else ok(/0 khoản/.test(await pg.locator('[data-testid=sq-cards] [data-acc=cho]').innerText()), W + ' CK chờ đã đối soát ở lượt 1440: thẻ "0 khoản"');
    await pg.locator('[data-testid=sq-cards] [data-acc=tm]').click(); await w(800);
    const top = num(await pg.locator('[data-testid=sq-bal]').first().innerText());
    ok(await pg.locator('[data-testid=sq-table] tbody tr').evaluateAll((rs) => rs.every((r) => r.dataset.acc === 'tm')) && top === (await card('tm')), W + ' bấm thẻ Tiền mặt: chỉ dòng tiền mặt, số dư chạy dòng trên cùng = két');
    await pg.locator('[data-testid=sq-cards] [data-acc=tm]').click(); await w(600);
    if (W > 640) {
      const tm0 = await card('tm'), nh0 = await card('nh');
      await kb.press('Alt+c'); await w(); await pg.locator('[data-testid=cs-cat] button', { hasText: 'Ăn uống' }).click();
      await pg.fill('#cs-amt', '50000'); await pg.fill('#cs-who', 'Quán cơm Đông'); await pg.click('[data-testid=cs-ok]'); await w(900); await kb.press('Escape'); await w(800);
      ok((await card('tm')) === tm0 - 50000 && (await pg.locator('[data-testid=sq-table] tbody tr', { hasText: 'Quán cơm Đông' }).count()) === 1, W + ' Alt+C phiếu chi 50.000 tiền mặt (có người nhận): két giảm, dòng mới trong sổ');
      await pg.fill('#sq-q', 'quan com dong'); await w(800);
      ok((await pg.locator('[data-testid=sq-table] tbody tr').count()) === 1 && !(await pg.getByTestId('sq-b0').count()), W + ' tìm không dấu "quan com dong": 1 dòng, không tính đầu / cuối kỳ');
      await pg.fill('#sq-q', ''); await w(800);
      await kb.press('Alt+q'); await w(); await pg.fill('#cq-amt', String(tm0 + 99999999)); await pg.click('#cq-ok'); await w(500);
      ok(/không chuyển quá số dư/.test(await pg.locator('[data-testid=cq-f]').innerText()), W + ' chuyển quá số dư két: chặn');
      await pg.fill('#cq-amt', '100000'); await pg.fill('#cq-note', 'Nộp tiền e2e'); await kb.press('Control+Enter'); await w(1200);
      ok(/Đã chuyển 100\.000đ Tiền mặt → Ngân hàng \(CQ\d{6}\)/.test(await toast()) && (await card('tm')) === tm0 - 150000 && (await card('nh')) === nh0 + 100000, W + ' Alt+Q chuyển 100.000 tiền mặt → ngân hàng: số CQ, tổng 2 quỹ không đổi');
      await pg.locator(`[data-ck="${CKNO}"] button`, { hasText: 'Đã về' }).click(); await w(1200);
      ok((await card('nh')) === nh0 + 100000 + 24000 && !(await pg.locator(`[data-ck="${CKNO}"]`).count()), W + ' CK chờ Đã về: quỹ Ngân hàng +24.000, hết khoản chờ');
      s = await sum();
      ok(s.b0 + s.i - s.o === s.b1 && s.b1 === (await card('tm')) + (await card('nh')), W + ' sau phiếu chi / chuyển quỹ / đối soát: sổ vẫn cân ' + JSON.stringify(s));
      /* người dùng 2026-10-31: Nguồn — nút "Tất cả" ⇄ "Bỏ chọn tất cả" */
      if (W < 640) { ok(!(await pg.getByTestId('sq-flts').isVisible()), W + ' bộ lọc gập sẵn, thấy sổ ngay'); await pg.click('#sq-flt'); }
      const all = pg.getByTestId('sq-all'), on = () => pg.locator('[data-testid=sq-src] [data-src][aria-pressed=true]').count();
      ok((await all.innerText()) === 'Bỏ chọn tất cả', W + ' Nguồn: đang chọn tất cả → nút "Bỏ chọn tất cả"');
      await all.click(); await w(400);
      ok((await on()) === 0 && (await all.innerText()) === 'Tất cả', W + ' bấm → bỏ chọn mọi nguồn, nút đổi thành "Tất cả"');
      await all.click(); await w(400);
      ok((await on()) === (await pg.locator('[data-testid=sq-src] [data-src]').count()), W + ' bấm "Tất cả" → chọn lại mọi nguồn');
      const [d] = await Promise.all([pg.waitForEvent('download', { timeout: 10000 }), pg.click('#sq-xls')]);
      ok(/^so-quy-\d{4}-\d{2}-\d{2}\.xlsx$/.test(d.suggestedFilename()), W + ' Xuất Excel (Chủ): tải ' + d.suggestedFilename());
      await pg.click('#sq-print'); await w(1200);
      ok(/SỔ QUỸ/.test(await pg.locator('[data-modal]').last().innerText()), W + ' In sổ A4: hộp in có phiếu SỔ QUỸ');
      await kb.press('Escape'); await w();
      await pg.locator('[data-testid=sq-table] tbody tr a').first().click(); await w(1500);
      ok(/#\/so-chung-tu\?q=/.test(pg.url()) && (await pg.inputValue('#sc-q')) !== '', W + ' bấm số chứng từ: mở Sổ chứng từ, ô tìm điền sẵn số');
    } else {
      ok((await pg.locator('[data-testid=sq-table] thead').isHidden()) && (await pg.locator('[data-testid=sq-out-c]', { hasText: '−' }).count()) > 0, W + ' điện thoại: dòng sổ dạng thẻ, khoản chi có dấu −');
      ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), W + ' không tràn ngang');
    }
    ok(!errs.length, W + ' không lỗi JS ' + errs.join(' | '));
  } catch (e) { ok(false, W + ' lỗi: ' + e.message); }
  await pg.close();
}
/* nhân viên ngoài */
{ const pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), kb = pg.keyboard;
  await pg.goto(BASE + '#/so-quy'); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400); await pg.locator('[role=option]', { hasText: 'Lan' }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1200); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(200); }
  await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForTimeout(300); await pg.evaluate(() => { location.hash = '#/so-quy'; }); await pg.waitForTimeout(800);
  ok((await pg.getByTestId('sq-nv').count()) === 1 && !(await pg.getByTestId('sq-cards').count()), 'Nhân viên ngoài: không vào Sổ quỹ');
  await pg.close(); }
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
