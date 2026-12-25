/* KM-1 đợt 3 W9 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-30, wireframe km-1.html W9) · 1280 / 390 / 320. Hàng, số là ví dụ.
   HĐ quạt ×2 + quà (bộ KM) ×2 → Đổi / Trả: trả 1 quạt → nhắc "kèm quà", mặc định trả cả quà (dòng quà tự 1, hoàn 0đ)
   · "Khách giữ quà" → trừ giá bán quà 120.000, hoàn 330.000 → máy chủ ghi phiếu trả 330.000 · lần 2 trả cả quà → hoàn 450.000, quà về (dòng quà trả 1) · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (id, name, base) => call('POST', 'catalog/products', { id, code: id.toUpperCase(), name, alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', base, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {} });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const A = `rq${W}${T}`, G = `rg${W}${T}`, SID = `r${W}${T}`;
  await P(A, `Quạt trả KM ${W} ${T}`, 450000); await P(G, `Ổ cắm quà ${W} ${T}`, 120000);
  await call('POST', 'inventory/adjust', { why: 'e2e KM-3', lines: [{ pid: A, v: 10 }, { pid: G, v: 10 }] });
  const old = (await call('GET', 'catalog')).kmSets ?? [];
  await call('PUT', 'catalog/settings/kmSets', [...old, { id: SID, n: `Quạt tặng ổ cắm ${W}`, on: true, auto: true, from: '', to: '', min: 1, per: 'moi', giam: null, pids: [A], gifts: [{ opts: [{ pid: G, vid: null, unit: 'cái', q: 1 }] }] }]);
  const inv = await call('POST', 'sales/invoices', { uid: `km3${W}${T}`, cid: 'walk', group: 'Lẻ', need: 900000, pay: { cash: 900000 }, discount: { type: 'vnd', val: 0 },
    lines: [{ pid: A, vid: null, unit: 'cái', qty: 2, total: 900000 }, { pid: G, vid: null, unit: 'cái', qty: 2, total: 0, km: { v: 240000, k: 'all', x: 0, w: 'x', set: SID, par: 0, gi: 0 } }] });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const rets = async () => (await call('GET', 'sales/invoices')).rets.filter((r) => r.hd === inv.no);
  const openRet = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } await pg.evaluate(() => { location.hash = '#/'; }); await w(400); await pg.evaluate((no) => { location.hash = '#/?hd=' + no; }, inv.no); await w(900); await pg.getByTestId('h-list').getByText('HĐ ' + inv.no).first().click(); await w(); await pg.locator('[data-modal]').last().getByRole('button', { name: /Đổi \/ Trả/ }).first().click(); await w(); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); }
    s = 'trả 1 quạt, giữ quà';
    await openRet();
    await pg.fill('#rq-0', '1'); await w(300);
    ok(/kèm quà: Ổ cắm quà .+ ×1/.test(await pg.getByTestId('rt-km-0').innerText()) && await pg.inputValue('#rq-1') === '1', `${W}: trả 1 quạt → nhắc "kèm quà ×1", dòng quà tự trả 1 (mặc định trả cả quà)`);
    ok(/450\.000đ/.test(await pg.getByTestId('rt-sum').innerText()), `${W}: trả cả quà → hoàn 450.000 (quà 0đ)`);
    await pg.getByRole('button', { name: 'Khách giữ quà' }).click(); await w(300);
    ok(/−120\.000/.test(await pg.getByTestId('rt-kmded-0').innerText()) && /330\.000đ/.test(await pg.getByTestId('rt-sum').innerText()) && !(await pg.inputValue('#rq-1')), `${W}: khách giữ quà → trừ 120.000, hoàn 330.000, quà không trả`);
    ok(!(await lay()), `${W}: hộp trả không tràn`);
    await pg.getByRole('button', { name: /CHỈ TRẢ/ }).click(); await w(1500);
    let rs = await rets();
    ok(rs.length === 1 && +rs[0].refund === 330000, `${W}: máy chủ ghi phiếu trả hoàn 330.000`);
    s = 'trả quạt còn lại, trả cả quà';
    await openRet();
    await pg.fill('#rq-0', '1'); await w(300);
    ok(await pg.inputValue('#rq-1') === '1' && /450\.000đ/.test(await pg.getByTestId('rt-sum').innerText()), `${W}: lần 2 trả cả quà: quà 1, hoàn 450.000`);
    await pg.getByRole('button', { name: /CHỈ TRẢ/ }).click(); await w(1500);
    rs = await rets();
    ok(rs.length === 2 && +rs[1].refund === 450000, `${W}: máy chủ ghi phiếu trả thứ 2 hoàn 450.000 (quà về kho)`);
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/km3-${W}.png`, fullPage: true }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
