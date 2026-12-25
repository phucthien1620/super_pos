/* VC-2 trên MÁY CHỦ THẬT (DUYỆT WIREFRAME hd-dk1.html W4, 2026-12-12), 1280 / 390 / 320. Tên, số là ví dụ.
   Việc cần làm (Alt+J) làm ngay trong hộp, không rời POS: Giao hàng (chọn người giao → Bắt đầu giao · Đã giao thu đủ) · Đang ở ngoài (NCC hẹn trả)
   · Trả trước NCC (ghi chú + nhắc lại sau n ngày → đơn mua ghi nhật ký, ngày cần hàng mới) · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const lan = (await call('GET', 'sales/ships?days=1')).drivers.find((d) => d.kind === 'nv' && d.name === 'Lan');
const plus = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv');
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, T = W + '' + (Date.now() % 10000);
  const mk = async (k) => (await call('POST', 'sales/invoices', { uid: 'vc2' + k + T, cid: 'walk', walk: { name: 'Khách VC ' + k + T, phone: '0909' + T.slice(-6).padStart(6, '0') }, group: 'Lẻ',
    lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: { cod: 24000 }, discount: { type: 'vnd', val: 0 },
    delivery: { on: true, name: 'Khách VC ' + k + T, phone: '0909 ' + T, addr: k + T + ' Lê Lợi', zone: '', note: '', fee: 0, feeBy: 'Khách', cod: true, when: '' } })).ship;
  const s1 = await mk('a'), s2 = await mk('b');
  await call('POST', 'sales/ships', { no: s2, do: 'start', drv: lan.id });
  const sc = await call('POST', 'svc/sc', { name: 'Khách VC2 ' + T, phone: '0918 ' + T.slice(-6, -3) + ' ' + T.slice(-3), hen: plus(12), items: [{ name: 'Máy mài VC2 ' + T, kind: 'sc', tt: 'Cũ', loi: 'không chạy' }] });
  await call('POST', `svc/sc/${sc.no}/step`, { i: 0, a: 'kiem' });
  await call('POST', `svc/sc/${sc.no}/step`, { i: 0, a: 'ngoai', to: 'Hãng VC2 ' + T, how: 'tay', xeAmt: 0, xeBy: 'ch', bao: 'Gọi điện' });
  const sid = (await call('POST', 'purchase/suppliers', { name: `NCC VC2 ${T}`, phone: '0282' + T.slice(-6).padStart(6, '0'), term: 30 })).id;
  const po = (await call('POST', 'purchase/orders', { orders: [{ sid, expOff: -2, lines: [{ pid: 'keo', vid: null, unit: 'thùng', qty: 1, price: 400000 }] }] })).nos[0];
  await call('POST', 'purchase/prepay', { po, amt: 100000, m: 'Tiền mặt' });
  const ctx = await br.newContext({ timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const lay = () => pg.evaluate(() => { const bad = []; if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('trang rộng ' + document.documentElement.scrollWidth);
    for (const e of document.querySelectorAll('[data-modal] *')) { const b = e.getBoundingClientRect(); if (b.width && b.right > innerWidth + 1 && !e.closest('.overflow-x-auto, .overflow-auto')) bad.push('lòi: ' + (e.innerText || e.tagName).slice(0, 30)); }
    for (const b of document.querySelectorAll('[data-testid=rem-q] .btn, [data-testid=rem-q] select')) if (b.scrollWidth > b.clientWidth + 1) bad.push('chữ bị cắt: ' + b.textContent.slice(0, 30));
    return [...new Set(bad)].slice(0, 5); });
  const row = (id) => pg.locator(`[data-rid="${id}"]`);
  const rem = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } await pg.locator('#q').focus(); await kb.press('Alt+j'); await w(1200); };
  let st = '';
  try {
    st = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    await rem();
    st = 'giao hàng chờ';
    const r1 = row('pg' + s1);
    ok(await r1.getByTestId('rq-start').isDisabled(), `${W}: ${s1} chưa chọn người giao → Bắt đầu giao tắt`);
    const L = await lay(); ok(!L.length, `${W}: Việc cần làm (có nút làm ngay) không tràn ${L.join(' | ')}`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/vc2-${W}.png`, fullPage: true }).catch(() => {});
    await r1.getByTestId('rq-drv').selectOption(lan.id); await r1.getByTestId('rq-start').click(); await w(1500);
    const g1 = (await call('GET', 'sales/ships?days=1')).ships.find((x) => x.no === s1);
    ok(g1.st === 'dang' && g1.drv === lan.id && await pg.locator('[data-modal]').count() > 0, `${W}: Bắt đầu giao ngay trong hộp → ${s1} đang giao · ${g1.drvName}, vẫn ở hộp Việc`);
    st = 'giao hàng đang giao';
    await row('pg' + s2).getByTestId('rq-done').click(); await w(1500);
    const g2 = (await call('GET', 'sales/ships?days=1')).ships.find((x) => x.no === s2);
    { const L2 = await lay(); ok(!L2.length, `${W}: sau khi bấm, nút làm ngay không cắt chữ / tràn ${L2.join(' | ')}`); }
    ok(g2.st === 'nop' && g2.got === 24000, `${W}: Đã giao · thu đủ → ${s2} chờ nộp ${g2.got}`);
    st = 'chờ nộp tiền'; /* GN-11: dòng nói rõ đã thu · ai giữ · ai bấm ở máy nào, nhận tiền ngay tại dòng */
    const r2 = row('pg' + s2), t2 = (await r2.innerText()).replace(/\s+/g, ' ');
    ok(/Đã thu 24\.000đ · Lan đang giữ · Chủ bấm ở .+ \d\d:\d\d/.test(t2) && /chờ nộp tiền/.test(await r2.getByTestId('rq-wait').innerText()), `${W}: dòng ghi rõ chờ nộp, ai bấm, máy nào (${t2})`);
    ok((await r2.getByTestId('rq-nop').boundingBox()).height >= (ph ? 40 : 24), `${W}: có nút Đã nhận tiền mặt`);
    if (process.env.SHOT) { await r2.scrollIntoViewIfNeeded(); await pg.screenshot({ path: `${process.env.SHOT}/vc2-nop-${W}.png` }).catch(() => {}); }
    await r2.getByTestId('rq-nop').click(); await w(1500);
    const g3 = (await call('GET', 'sales/ships?days=1')).ships.find((x) => x.no === s2);
    ok(g3.st === 'xong' && !!g3.nop && !(await r2.count()), `${W}: Đã nhận tiền mặt → ${s2} Xong, phiếu thu ${g3.nop}, dòng hết treo`);
    st = 'đang ở ngoài';
    const r3 = row('ng' + sc.no + '-1');
    await r3.getByTestId('rq-hen').fill(plus(3)); await r3.getByTestId('rq-nhen').click(); await w(1500);
    const it = (await call('GET', 'svc/sc')).find((x) => x.no === sc.no)?.items[0];
    ok(it?.ext?.nhen === plus(3), `${W}: Đang ở ngoài → NCC hẹn trả ${it?.ext?.nhen}`);
    st = 'trả trước NCC';
    const r4 = row('pp' + po);
    await r4.getByTestId('rq-note').fill('thứ 2 gửi xe'); await r4.getByTestId('rq-nd').selectOption('2'); await r4.getByTestId('rq-ncc').click(); await w(1500);
    const o = (await call('GET', 'purchase')).po.find((x) => x.no === po);
    ok(o.expOff === 1 && /thứ 2 gửi xe/.test(o.log?.at(-1)?.t ?? '') && !(await row('pp' + po).count()), `${W}: Đã gọi NCC → ${po} ghi "${o.log?.at(-1)?.t}", hết nhắc tới khi qua ngày mới`);
    ok((pg.url().endsWith('#/') || pg.url().endsWith('/')) && await pg.locator('[data-modal]').count() > 0, `${W}: suốt các bước vẫn ở POS + hộp Việc (không mở trang khác)`);
  } catch (e) { ok(false, `${W}: lỗi ở bước ${st}: ${String(e.message).split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/vc2-err-${W}.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang ' + errs.slice(0, 3).join(' | '));
await br.close();
console.log(fail ? `VC2: ${fail} FAIL` : 'VC2: tất cả PASS');
process.exit(fail ? 1 : 0);
