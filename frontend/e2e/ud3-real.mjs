/* UD-1 đợt 3 trên MÁY CHỦ THẬT (ud-1.html mục 4 · Việc cần làm · Báo cáo › Ưu đãi · Đổi / trả hàng). Hàng riêng UDT (24.000, vốn 17.300).
   Chương trình 100% lãi, mốc 200.000 → phiếu 30.000, hạn 2 ngày. Mỗi khổ: khách mới có SĐT, HĐ A phát phiếu A (chưa dùng), HĐ B phát phiếu B rồi dùng ở HĐ C.
   Việc cần làm "Phiếu sắp hết hạn" (Còn 2 ngày, Gọi khách) → Đã báo → ẩn · Trả 1 cái HĐ A: hộp ghi "huỷ phiếu", hoàn 24.000 → máy chủ huỷ phiếu
   · Trả 1 cái HĐ B: "khách đã dùng → trừ −24.000", hoàn 0 · Báo cáo › Ưu đãi: bảng phiếu, bấm "Huỷ" → danh sách. 1280 / 390 / 320 không tràn, nút ≥ 44px. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), T = Date.now() % 100000, PID = 'udt' + T;
const ud0 = (await call('GET', 'catalog')).ud;
await call('POST', 'catalog/products', { id: PID, code: 'UDT-' + T, name: 'Keo trả ' + T, cat: 'dn-van', alias: '', spec: '', brand: '', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, base: 24000, costMode: 'cd', costFix: 17300 });
await call('POST', 'inventory/adjust', { why: 'e2e UD-3', lines: [{ pid: PID, v: 200 }] });
await call('PUT', 'catalog/settings/ud', [{ id: 'r' + T, n: 'Phiếu E2E3', on: true, y: 100, tiers: [{ at: 200000, giao: 0, phieu: 30000 }], sc: { all: true }, ph: { days: 2, minx: 2, from: 10000, day1: false } }]);
const sell = (uid, cid, q, ex = {}) => call('POST', 'sales/invoices', { uid, cid, group: 'Lẻ', lines: [{ pid: PID, vid: '', unit: 'cái', qty: q, total: q * 24000 }], need: q * 24000 - (ex.pmh ? 30000 : 0), pay: { cash: q * 24000 - (ex.pmh ? 30000 : 0) }, discount: { type: 'vnd', val: 0 }, ...ex });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const cid = `u3${W}${T}`;
  await call('POST', 'sales/customers', { id: cid, name: `Khách UD3 ${W} ${T}`, type: 'than', member: false, group: 'Lẻ', phone: '0908' + String(W).padStart(4, '0').slice(-3) + String(T).padStart(5, '0').slice(-3), limit: 0 });
  const A = await sell(`u3a${W}${T}`, cid, 10), B = await sell(`u3b${W}${T}`, cid, 10);
  const C = await sell(`u3c${W}${T}`, cid, 3, { pmh: B.ph.code, udPh: false });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const esc = async () => { for (let i = 0; i < 6 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const txt = async (sel) => ((await pg.locator(sel).first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ');
  const ret = async (no) => {
    await esc(); await pg.evaluate((n) => { location.hash = '#/?hd=' + n; }, no); await w(900);
    await pg.getByTestId('h-list').getByText('HĐ ' + no).first().click(); await w();
    await pg.getByRole('button', { name: /^Đổi \/ Trả/ }).first().click(); await w();
    await pg.fill('#rq-0', '1'); await w(300);
  };
  let s = '';
  try {
    s = 'đăng nhập';
    ok(A.ph?.code && B.ph?.code && C.no, `${W}: máy chủ phát ${A.ph?.code} (HĐ ${A.no}), ${B.ph?.code} dùng ở ${C.no}`);
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login] [role=option]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(1200); await esc();

    s = 'Việc cần làm';
    await kb.press('Alt+j'); await w(1200);
    const row = pg.locator(`[data-rid="vs${A.ph.code}"]`);
    ok(await row.count() === 1 && /Còn 2 ngày/.test(await row.innerText()) && /30\.000đ/.test(await row.innerText()), `${W}: Việc cần làm "Phiếu sắp hết hạn" ${A.ph.code}: "${(await row.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120)}"`);
    ok(!(await pg.locator(`[data-rid="vs${B.ph.code}"]`).count()), `${W}: phiếu đã dùng không nhắc`);
    ok(!(await lay()), `${W}: Việc cần làm không tràn`);
    await row.getByTestId('rem-go').click(); await w(1500);
    ok(!(await pg.locator(`[data-rid="vs${A.ph.code}"]`).count()), `${W}: Đã báo → hết nhắc`);
    await esc();

    s = 'trả HĐ phiếu chưa dùng';
    await ret(A.no);
    ok(/Phiếu .*chưa dùng → huỷ phiếu/.test(await txt('[data-testid=rt-ud]')) && /24\.000đ/.test(await txt('[data-testid=rt-sum]')), `${W}: hộp Trả hàng "${await txt('[data-testid=rt-ud]')}" · ${await txt('[data-testid=rt-sum]')}`);
    ok(!(await lay()), `${W}: hộp Trả hàng không tràn`);
    await pg.getByRole('button', { name: /CHỈ TRẢ/ }).click(); await w(1500);
    const va = (await call('GET', 'sales/vouchers?code=' + A.ph.code));
    ok(va.st === 'huy', `${W}: máy chủ huỷ ${A.ph.code} (${va.st})`);

    s = 'trả HĐ phiếu đã dùng';
    await ret(B.no);
    ok(/khách đã dùng → trừ −24\.000/.test(await txt('[data-testid=rt-ud]')) && /^CỬA HÀNG HOÀN 0đ/.test(await txt('[data-testid=rt-sum]')), `${W}: "${await txt('[data-testid=rt-ud]')}" · ${await txt('[data-testid=rt-sum]')}`);
    await pg.getByRole('button', { name: /CHỈ TRẢ/ }).click(); await w(1500);
    const rs = (await call('GET', 'sales/invoices?no=' + B.no)).rets.filter((x) => x.hd === B.no);
    ok(rs.length === 1 && rs[0].refund === 0 && rs[0].ud?.vc?.[0]?.cut === 24000, `${W}: máy chủ phiếu trả hoàn 0, trừ phiếu 24.000`);
    await esc();

    s = 'Báo cáo › Ưu đãi';
    await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await w(1200);
    await pg.locator('[data-tab=ud]').click(); await pg.waitForSelector('[data-testid=rp-ud]'); await w(800);
    await pg.locator('[data-ud=huy]').click(); await w(300);
    ok(new RegExp(A.ph.code).test(await txt('[data-testid=ud-list]')), `${W}: bấm "Huỷ" → danh sách có ${A.ph.code}`);
    ok(!(await lay()), `${W}: Báo cáo › Ưu đãi không tràn`);
    if (ph) { const h = (await pg.locator('[data-ud=huy]').boundingBox())?.height ?? 0; ok(h >= 43, `${W}: dòng bấm cao ${Math.round(h)}px`); }
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/ud3-rp-${W}.png`, fullPage: true }).catch(() => {});
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${String(e.message || e).split('\n')[0]}`); }
  await ctx.close();
}
await call('PUT', 'catalog/settings/ud', ud0 ?? []);
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
