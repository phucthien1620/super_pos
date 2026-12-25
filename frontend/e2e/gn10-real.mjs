/* GN-10 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-07, gn-10.html W1–W5), 1280 / 390 / 320. Tên, số tiền là ví dụ.
   C1 cột rộng theo số phiếu (Đang giao đông → rộng hơn Chờ giao) · nút Gọi / Bản đồ / Lượt một hàng (điện thoại ≥ 44px) ·
   C2 hộp Đang giao một số cần thu, nút "GIAO ĐỦ · THU …", "Khác" đóng sẵn · C3 không "TB 0 phút" ·
   C4 gửi ngoài có NCC hẹn trả → dòng món ghi ngày hẹn, Việc cần làm ghi "NCC hẹn", Dời hẹn ghi được · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const lan = (await call('GET', 'sales/ships?days=1')).drivers.find((d) => d.kind === 'nv' && d.name === 'Lan');
const plus = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv'), dm = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const T = W + '' + (Date.now() % 10000);
  const mk = async (k) => (await call('POST', 'sales/invoices', { uid: 'g10' + k + T, cid: 'walk', walk: { name: 'Khách ' + k + T, phone: '0909' + T.slice(-6).padStart(6, '0') }, group: 'Lẻ',
    lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: { cod: 24000 }, discount: { type: 'vnd', val: 0 },
    delivery: { on: true, name: 'Khách ' + k + T, phone: '0909 ' + T, addr: k + T + ' Lê Lợi', zone: '', note: '', fee: 0, feeBy: 'Khách', cod: true, when: '' } })).ship;
  const ds = []; for (const k of 'abcdef') ds.push(await mk(k));
  await call('POST', 'sales/ships', { do: 'luot', drv: lan.id, nos: ds }).catch(async () => { for (const x of ds) await call('POST', 'sales/ships', { no: x, do: 'start', drv: lan.id }); });
  const done1 = await mk('x'); await call('POST', 'sales/ships', { no: done1, do: 'start', drv: lan.id }); await call('POST', 'sales/ships', { no: done1, do: 'done', got: 24000 }); /* giao xong ngay: 0 phút */
  const ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const wide = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/giao-nhan'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-col=cho]'); await w(1500); await esc();

    s = 'C1';
    if (W === 1280) {
      const [cw, dw] = [await pg.locator('[data-col=cho]').boundingBox(), await pg.locator('[data-col=dang]').boundingBox()];
      ok(dw.width > cw.width * 1.2 || (await pg.locator('[data-col=dang] [data-pg]').count()) <= (await pg.locator('[data-col=cho] [data-pg]').count()), `${W}: cột Đang giao (đông) rộng ${Math.round(dw.width)}px · Chờ giao ${Math.round(cw.width)}px`);
    } else await pg.click('[data-tab=dang]');
    await w(300);
    const acts = pg.locator(`[data-pg="${ds[0]}"]`).locator('..').getByTestId('c-acts');
    const bx = await acts.locator('a, button').evaluateAll((a) => a.map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; }));
    ok(bx.length >= 2 && bx.every((b) => b[0] === bx[0][0]), `${W}: Gọi · Bản đồ · Lượt một hàng (${bx.map((b) => b.join('/')).join(' ')})`);
    if (W < 500) ok(bx.every((b) => b[1] >= 44), `${W}: nút thẻ ≥ 44px`);
    ok(!/TB 0 phút/.test(await pg.getByTestId('gn-drvs').innerText().catch(() => '')), `${W}: C3 không còn "TB 0 phút"`);
    ok(!(await wide()), `${W}: không tràn ngang (bảng)`);

    s = 'C2';
    await pg.click(`[data-pg="${ds[0]}"]`); await w(600);
    ok(!(await pg.getByTestId('pg-cod').count()) && (await pg.getByTestId('pg-need').innerText()) === '24.000đ', `${W}: hộp Đang giao chỉ một số cần thu`);
    ok(await pg.getByTestId('pg-khac').getAttribute('open') === null && !(await pg.locator('#pg-got').isVisible()), `${W}: "Khác" đóng sẵn (ô tiền / lý do / CK ẩn)`);
    ok(/GIAO ĐỦ · THU 24\.000đ/.test(await pg.locator('#pg-ok').innerText()), `${W}: nút chính "${(await pg.locator('#pg-ok').innerText()).split('\n')[0]}"`);
    ok(!(await wide()), `${W}: hộp không tràn ngang`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gn10-pg-${W}.png` });
    if (await pg.locator('#pg-nop').count()) await pg.uncheck('#pg-nop');
    await pg.click('#pg-ok'); await w(1500);
    ok((await call('GET', 'sales/ships?no=' + ds[0])).st === 'nop', `${W}: GIAO ĐỦ một nút → Chờ nộp tiền`);
    await esc();

    if (W === 1280) {
      s = 'C4';
      const sc = await call('POST', 'svc/sc', { name: 'Khách NCC hẹn ' + T, phone: '0918 ' + T.slice(-6, -3) + ' ' + T.slice(-3), hen: plus(12), items: [{ name: 'Máy mài GN10 ' + T, kind: 'sc', tt: 'Cũ', loi: 'không chạy' }] });
      await call('POST', `svc/sc/${sc.no}/step`, { i: 0, a: 'kiem' });
      await call('POST', `svc/sc/${sc.no}/step`, { i: 0, a: 'ngoai', to: 'Hãng GN10 ' + T, how: 'tay', xeAmt: 0, xeBy: 'ch', bao: 'Gọi điện', nhen: plus(1) });
      await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, sc.no); await w(400); await pg.reload(); await w(2000); await esc();
      ok((await pg.getByTestId('it-nhen').first().innerText()).includes(dm(plus(1))), `${W}: dòng món ghi "NCC hẹn trả ${dm(plus(1))}"`);
      await pg.getByTestId('it-nhen-ed').first().click(); await w(200);
      await pg.getByTestId('it-nhen-box').getByRole('button', { name: 'NCC hẹn trả sau 7 ngày' }).click(); await pg.getByTestId('it-nhen-ok').click(); await w(1500);
      ok((await pg.getByTestId('it-nhen').first().innerText()).includes(dm(plus(7))), `${W}: Dời hẹn +7 → ${dm(plus(7))}`);
      await pg.evaluate(() => { location.hash = '#/'; }); await w(1500); await esc();
      await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+j'); await pg.waitForSelector('[data-testid=rem-list]'); await w(800);
      const t = await pg.locator(`[data-rid="ng${sc.no}-1"]`).innerText().catch(() => '');
      ok(/Đang ở ngoài/.test(t) && t.includes('NCC hẹn ' + dm(plus(7))), `${W}: Việc cần làm "Đang ở ngoài" ghi NCC hẹn: ${t.replace(/\s+/g, ' ').slice(0, 120)}`);
      await esc();
    }
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/gn10-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `GN-10: ${fail} FAIL` : 'GN-10: tất cả đạt'); process.exit(fail ? 1 : 0);
