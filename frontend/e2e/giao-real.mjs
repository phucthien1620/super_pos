/* Giao nhận với MÁY CHỦ THẬT ("đồng ý GN-1…GN-4"). Chạy qua e2e/real.sh.
   1440: POS bill 2 keo + Giao hàng (F8, COD) → F9 "Thu khi giao (COD)" → máy chủ: phiếu giao, không nợ khách · Giao nhận: tìm SĐT → Enter mở → + Xe ngoài mới → phí xe
   → Alt+B → thu thiếu (cần lý do) → Alt+D → Tiền đang ở người giao → Nộp tiền (trừ phí) → Sổ quỹ, nợ khách = phần thiếu.
   390: tab · nhân viên giao, thu đủ → nộp · giao thất bại (lý do) → Xong + Thất bại · Nhân viên: không có nút Nộp tiền. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, PH = '0907' + String(T).padStart(6, '0');
const cu = await call('POST', 'sales/customers', { name: 'Khách giao ' + T, type: 'than', phone: PH, limit: 0 });
const ships = async () => (await call('GET', 'sales/ships?days=7')).ships;
const cust = async () => (await call('GET', 'sales/customers')).find((x) => x.id === cu.id);
const DL = (o = {}) => ({ on: true, name: 'Khách giao ' + T, phone: PH, addr: `${T} Lê Lợi`, note: '', fee: 0, feeBy: 'Khách', cod: true, ...o });
const sell = (uid, o = {}) => call('POST', 'sales/invoices', { uid: uid + T, cid: cu.id, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: { cod: 24000 },
  discount: { type: 'vnd', val: 0 }, delivery: DL(o) });
const br = await chromium.launch(), errs = [];
const login = async (pg, who, hash) => {
  const kb = pg.keyboard;
  await pg.goto(BASE + hash); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(200); }
};
const mk = async (W, H) => { const pg = await (await br.newContext({ viewport: { width: W, height: H } })).newPage(); pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept()); return pg; };
const col = (pg, no) => pg.evaluate((n) => document.querySelector(`[data-pg="${n}"]`)?.closest('[data-col]')?.dataset.col, no);
const toast = async (pg) => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
/* ---------- 1440 ---------- */
{
  const pg = await mk(1440, 900), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  try {
    await login(pg, 'Chủ', '#/'); await pg.waitForSelector('[data-pid]');
    await pg.locator('#q').focus(); await kb.press('F4'); await w(); await pg.getByLabel('Tìm khách').fill(PH.slice(-6)); await w(600); await pg.click(`text=Khách giao ${T}`); await w(500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    await pg.fill('#q', '2*keo'); await w(400); await kb.press('Enter'); await w();
    await pg.locator('#q').focus(); await kb.press('F8'); await w(600);
    await pg.fill('#sh-n', 'Khách giao ' + T); await pg.fill('#sh-p', PH); await pg.fill('#sh-a', `${T} Lê Lợi, P.1`);
    await pg.fill('#sh-f', '30.000'); await pg.getByLabel('Thu hộ khi giao (COD)').check(); await w(200);
    await pg.selectOption('#sh-d', 'new'); await w(200); await pg.fill('#shx-name', 'Xe F8 ' + T); await pg.fill('#shx-plate', '60A-' + T); await pg.click('#shx-ok'); await w(1000);
    ok(await pg.locator('#sh-d').isVisible() && /Xe F8/.test(await pg.locator('#sh-d option:checked').innerText()), 'F8-1: + Xe ngoài mới trong hộp Giao hàng → hộp vẫn mở, chọn sẵn xe vừa thêm');
    await pg.locator('#sh-a').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(300);
    ok(await pg.locator('[data-pm=debt]').getAttribute('aria-pressed') === 'true', 'F8-2: F9 trong hộp Giao hàng → lưu + mở Thanh toán, chọn sẵn COD');
    ok(/Thu khi giao \(COD\)/.test(await pg.locator('[data-pm=debt]').innerText()) && await pg.getByTestId('pay-cod').isVisible(), 'POS F9: bill có giao + COD → nút "Thu khi giao (COD)", không ghi nợ');
    { const bt = await pg.locator('#py-ok').innerText(), dl = await pg.getByTestId('pay-debtln').innerText();
      ok(/THU KHI GIAO [\d.]+ & HOÀN TẤT/.test(bt) && !/GHI NỢ/.test(bt) && /^Không ghi nợ/.test(dl) && !/hạn mức/.test(dl), `COD: nút "${bt.replace(/\s+/g, ' ')}" · "${dl}" (không chữ ghi nợ / hạn mức)`); }
    await pg.click('#py-ok'); await w(2500);
    { const a = pg.getByTestId('rcp-ship'), t = await toast(pg);
      ok(await a.isVisible() && /giao-nhan\?pg=PG\d+/.test(await a.getAttribute('href') ?? ''), 'GP-3: hộp hoá đơn có "Đã lập phiếu giao PG… · Mở phiếu"');
      ok(/Đã lập phiếu giao PG\d+/.test(t), 'GP-3: thông báo "Đã lập phiếu giao PG…" + Mở phiếu · thấy: ' + t.slice(0, 120)); }
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    const s1 = (await ships()).find((s) => s.phone === PH); /* giá keo có thể đã đổi ở bộ trước: số tiền tính theo phiếu */
    const fm = (n) => n.toLocaleString('vi-VN'), got = s1 ? s1.cod - 8000 : 0;
    ok(/Xe F8/.test(s1?.drvName ?? ''), 'phiếu giao gắn sẵn người giao đã chọn ở F8 (xe vừa thêm)');
    await pg.locator('#q').focus(); await kb.press('Alt+o'); await w(800); await pg.getByTestId('h-list').getByText('HĐ ' + s1.hd).click(); await w(300);
    ok(/phí giao \+30\.000/.test(await pg.getByTestId('h-tot').innerText()) && (await pg.getByTestId('h-detail').innerText()).includes(`Tổng ${fm(s1.cod)}đ`),
      `sổ Hoá đơn: HĐ có phí giao khách chịu +30.000, Tổng ${fm(s1.cod)} (gồm phí) — in lại cùng số`);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    ok(!!s1 && s1.st === 'cho' && s1.fee === 30000 && s1.cod > 30000 && (await cust()).debt === 0, `1440 máy chủ: phiếu giao ${s1?.no ?? '—'} cần thu ${fm(s1?.cod ?? 0)} (2 keo + phí 30.000), khách không nợ`);
    /* GP-1 / GP-2: nút Việc đếm phiếu giao, hộp Việc cần làm có phiếu Chờ giao → Mở phiếu đi thẳng tới phiếu */
    await pg.locator('#q').focus(); await kb.press('Alt+j'); await w(800);
    { const row = pg.locator(`[data-rid="pg${s1.no}"]`), n = +(/(\d+) việc/.exec(await pg.locator('[data-k=j]').getAttribute('aria-label') ?? '')?.[1] ?? 0);
      ok(await row.isVisible() && /Chờ giao/.test(await row.innerText()) && /Xe F8/.test(await row.innerText()) && n >= await pg.locator('[data-rid^=pg]').count(),
        `GP-1/2: Việc cần làm có ${s1.no} "Chờ giao · Xe F8…", nút Việc đếm cả phiếu giao (${n} việc)`);
      await row.getByTestId('rem-go').click(); await w(1500); }
    ok(/#\/giao-nhan$/.test(pg.url()) && new RegExp(s1.no).test(await pg.locator('[data-modal]').innerText()), 'GP-2: Mở phiếu → màn Giao nhận, mở thẳng đúng phiếu');
    await kb.press('Escape'); await w(300);
    /* Giao nhận */
    await pg.evaluate(() => { location.hash = '#/giao-nhan'; }); await w(1500);
    ok(await pg.locator('[data-col]').evaluateAll((c) => c.filter((x) => x.offsetParent).length) === 4, '1440 #/giao-nhan: 4 cột');
    await pg.evaluate(() => document.activeElement?.blur()); await kb.press('/'); await kb.type(PH); await w(400); await kb.press('Enter'); await w(600);
    ok(new RegExp(s1.no).test(await pg.locator('[data-modal]').innerText()), '/ → tìm SĐT, còn 1 phiếu Enter → mở phiếu');
    await pg.getByTestId('pg-more').click(); await w(200); await pg.click('#pg-prt'); await w(400);
    for (const z of ['K80', 'A5']) {
      await pg.locator('[data-modal]').last().getByRole('radio', { name: new RegExp('^' + z) }).click(); await w(200);
      const t = await pg.locator('.prt').innerText(), l0 = s1.lines[0];
      ok(t.includes('CẦN THU KHI GIAO') && /\(số trên đã gồm phí giao\)/.test(t) && !/gồm phí giao\)\s*30\.000/.test(t) && t.includes(fm(s1.cod)) && !/Phí giao/.test(t) && t.includes(`${l0.qty} ${l0.unit}`),
        `In phiếu giao ${z}: một dòng tổng cần thu ${fm(s1.cod)} (gồm phí), không dòng phí giao, có số lượng "${l0.qty} ${l0.unit}"`);
    }
    await pg.locator('[data-modal]').last().getByRole('button', { name: 'Đóng', exact: true }).click(); await w(300);
    await pg.selectOption('#pg-d', 'new'); await w(200); await pg.fill('#nx-name', 'Xe e2e ' + T); await pg.fill('#nx-phone', '0909' + T); await pg.fill('#nx-plate', '51C-' + T); await pg.click('#nx-ok'); await w(1000);
    ok(/Xe e2e/.test(await pg.locator('#pg-d option:checked').innerText()) && await pg.locator('#pg-xf').isVisible(), '+ Xe ngoài mới → phiếu vẫn mở, chọn sẵn xe vừa thêm, hiện ô phí xe');
    await pg.fill('#pg-xf', '40.000'); await pg.locator('#pg-xf').press('Tab'); await kb.press('Alt+b'); await w(1500);
    ok((await col(pg, s1.no)) === 'dang', 'Alt+B → Đang giao');
    await pg.click(`[data-pg="${s1.no}"]`); await w(500); if (!(await pg.locator('#pg-got').isVisible())) { await pg.locator('[data-testid=pg-khac] > summary').click(); await w(200); } /* GN-10 C2: thu thiếu / lý do nằm trong Khác */ await pg.fill('#pg-got', fm(got)); await pg.locator('#pg-got').press('Tab'); await w(200); await kb.press('Alt+d'); await w(800);
    ok(/chọn Khách nợ hoặc Lý do khác/.test(await pg.getByTestId('pg-err').innerText()) && (await col(pg, s1.no)) === 'dang', 'GN2-2: thu thiếu chưa chọn Khách nợ / Lý do khác → báo, chưa chuyển');
    await pg.check('input[name=sh][value=no]'); await pg.fill('#pg-why', 'khách trả thiếu 8.000'); await pg.uncheck('#pg-nop'); /* GN-7: bỏ tick để thử đường chờ nộp tiền */ await kb.press('Alt+d'); await w(1500);
    ok((await col(pg, s1.no)) === 'nop' && (await cust()).debt === 8000, 'Khách nợ → Đã giao · chờ nộp tiền; máy chủ: khách nợ phần thiếu 8.000');
    const row = pg.locator('[data-testid=gn-owe] [data-drv]', { hasText: 'Xe e2e ' + T });
    ok((await row.innerText()).includes(fm(got) + 'đ') && /40\.000đ/.test(await row.innerText()), `Tiền đang ở người giao: COD ${fm(got)}, phí xe 40.000`);
    await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + '/giao-real-board.png' });
    await row.locator('[data-nop]').click(); await w(400); await pg.check('input[name=nop][value=tru]'); await pg.click('#nop-ok'); await w(1500);
    const s1b = (await ships()).find((s) => s.no === s1.no);
    ok(new RegExp(`Đã ghi Sổ quỹ NT\\d+: Xe e2e \\d+ · 51C-\\d+ nộp ${fm(got - 40000).replace('.', '\\.')}đ`).test(await toast(pg)) && s1b.st === 'xong' && /^NT/.test(s1b.nop), `Nộp tiền (trừ phí) → Sổ quỹ ${s1b.nop}, nộp ${fm(got - 40000)}, phiếu Xong`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '1440 không tràn ngang');
  } catch (e) { ok(false, '1440 lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + '/giao-real-1440.png' }).catch(() => {}); }
}
/* ---------- 390 ---------- */
const b2 = await sell('g2-'), b3 = await sell('g3-');
const lan = (await call('GET', 'sales/ships?days=1')).drivers.find((d) => d.name === 'Lan');
{
  const pg = await mk(390, 844), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  try {
    await login(pg, 'Chủ', '#/giao-nhan'); await w(1200);
    ok((await pg.locator('[data-col]').evaluateAll((c) => c.filter((x) => x.offsetParent).length)) === 1 && /Chờ \d+/.test(await pg.getByTestId('gn-tabs').innerText()), '390: tab có số, chỉ 1 cột hiện');
    await pg.click(`[data-pg="${b2.ship}"]`); await w(400); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + '/giao-real-390.png' }); await pg.selectOption('#pg-d', lan.id); await pg.click('#pg-start'); await w(1500);
    await pg.click('[data-tab=dang]'); await w(300); await pg.click(`[data-pg="${b2.ship}"]`); await w(400); await pg.uncheck('#pg-nop'); /* GN-7 */ await pg.click('#pg-ok'); await w(1500);
    ok((await col(pg, b2.ship)) === 'nop', '390 nhân viên giao, thu đủ 24.000 → chờ nộp tiền');
    await pg.click(`[data-pg="${b3.ship}"]`).catch(async () => { await pg.click('[data-tab=cho]'); await w(300); await pg.click(`[data-pg="${b3.ship}"]`); }); await w(400);
    await pg.selectOption('#pg-d', lan.id); await pg.click('#pg-start'); await w(1500);
    await pg.click('[data-tab=dang]'); await w(300); await pg.click(`[data-pg="${b3.ship}"]`); await w(400); await pg.click('#pg-fail'); await w(500);
    ok(/lý do/.test(await pg.getByTestId('pg-err').innerText()), 'giao thất bại thiếu lý do → báo');
    if (!(await pg.locator('#pg-got').isVisible())) { await pg.locator('[data-testid=pg-khac] > summary').click(); await w(200); } /* GN-10 C2: thu thiếu / lý do nằm trong Khác */ await pg.fill('#pg-why', 'khách đi vắng'); await pg.click('#pg-fail'); await w(1500);
    await pg.click('[data-tab=xong]'); await w(300);
    ok((await col(pg, b3.ship)) === 'xong' && /Thất bại/.test(await pg.locator(`[data-pg="${b3.ship}"]`).innerText()) && /phiếu trả hàng/.test(await toast(pg)), 'thất bại + lý do → Xong, nhãn Thất bại, nhắc phiếu trả hàng');
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '390 không tràn ngang');
  } catch (e) { ok(false, '390 lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + '/giao-real-390.png' }).catch(() => {}); }
}
/* ---------- Nhân viên: thấy tiền ở người giao, không có nút Nộp tiền; API nộp 403 ---------- */
{
  const pg = await mk(1440, 900);
  await login(pg, 'Lan', '#/giao-nhan'); await pg.waitForTimeout(1500);
  const r = await (await asUser('Lan')).call('POST', 'sales/ships/nop', { drv: lan.id, how: 'du' }).then(() => 200, (e) => (/403/.test(String(e)) ? 403 : String(e)));
  ok((await pg.locator(`[data-testid=gn-owe] [data-drv="${lan.id}"]`).count()) === 1 && !(await pg.locator(`[data-nop="${lan.id}"]`).count()) && r === 403, 'Nhân viên: thấy dòng tiền của Lan, không có nút Nộp tiền, API 403');
  await call('POST', 'sales/ships/nop', { drv: lan.id, how: 'du' }); /* dọn: Chủ nhận tiền */
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
