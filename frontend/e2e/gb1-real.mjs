/* GB-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-29, wireframe gb-1.html), 1280 / 390 / 320. Hàng, số là ví dụ.
   W2 bill khách mua nhanh: ô hàng "Vừa bán 40.000 · giờ" (khác giá lẻ, nhấn) / "Vừa bán · giờ" (giống giá) · W1 công tắc Hiển thị tắt / bật, "Hôm nay n"
   · W3 tab Bán hôm nay: "Hôm nay: SL · n HĐ", chip "3 giá: 38.000–45.000" → bảng giá hôm nay gộp nhóm, người bán (tên + số lần), sửa giá · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), lan = (await asUser('Lan')).call, hoa = (await asUser('Cô Hoa')).call;
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat: 'dn-van', floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, ...o });
const sell = (c, uid, cid, group, pid, qty, total) => c('POST', 'sales/invoices', { uid, cid, group, lines: [{ pid, vid: null, unit: 'cái', qty, total }], need: total, pay: { cash: total }, discount: { type: 'vnd', val: 0 } });
const tho = await call('POST', 'sales/customers', { name: 'Thợ GB ' + T, type: 'than', phone: '0906' + String(T).padStart(6, '0'), limit: 0, group: 'Thợ' });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const a = `gba${W}${T}`, b = `gbb${W}${T}`, NA = `Van giá vừa bán ${W} ${T}`, NB = `Keo giá vừa bán ${W} ${T}`;
  await call('POST', 'catalog/products', P({ id: a, code: a.toUpperCase(), name: NA, base: 45000 }));
  await call('POST', 'catalog/products', P({ id: b, code: b.toUpperCase(), name: NB, base: 24000 }));
  await call('POST', 'inventory/adjust', { why: 'e2e GB-1', lines: [{ pid: a, v: 50 }, { pid: b, v: 50 }] });
  await sell(lan, `gb1${W}${T}`, 'walk', 'Lẻ', a, 2, 90000);
  await sell(hoa, `gb2${W}${T}`, 'walk', 'Lẻ', a, 1, 45000);
  await sell(call, `gb3${W}${T}`, tho.id, 'Thợ', a, 2, 76000);
  await sell(call, `gb4${W}${T}`, 'walk', 'Lẻ', a, 1, 40000); /* sửa giá, HĐ khách mua nhanh mới nhất */
  await sell(call, `gb5${W}${T}`, 'walk', 'Lẻ', b, 1, 24000);
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const tile = (id) => pg.locator(`[data-pid="${id}"]`).first();
  const dsp = async (t, on) => { await pg.getByTestId('dsp').click(); await w(300); await pg.getByTestId(t).setChecked(on); await w(300); /* POS-20: mặc định theo vai trò, đặt đúng trạng thái thay vì bấm đảo */ await kb.press('Escape'); await w(300); };
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    s = 'W2 giá vừa bán';
    await pg.fill('#q', `giá vừa bán ${W} ${T}`); await w(800);
    const va = await tile(a).getByTestId('t-vb').innerText().catch(() => ''), vbb = await tile(b).getByTestId('t-vb').innerText().catch(() => '');
    ok(/^Vừa bán 1 cái × 40\.000 · \d\d:\d\d$/.test(va) && !(await tile(a).getByTestId('t-vb').getAttribute('data-same')), `${W}: khác giá lẻ → "${va}"`);
    ok(/^Vừa bán \d+ cái · \d\d:\d\d$/.test(vbb), `${W}: giống giá lẻ → "${vbb}"`);
    ok(!(await lay()), `${W}: lưới không tràn`);
    s = 'W1 công tắc';
    await dsp('dsp-vb', false);
    ok(!(await tile(a).getByTestId('t-vb').count()), `${W}: tắt "Giá vừa bán" → không nhãn`);
    await dsp('dsp-vb', true); await dsp('dsp-hn', true);
    ok(/^Hôm nay 6$/.test(await tile(a).getByTestId('t-hn').innerText().catch(() => '')), `${W}: bật "Số bán hôm nay" → Hôm nay 6`);
    await dsp('dsp-hn', false); ok(!(await tile(a).getByTestId('t-hn').count()), `${W}: tắt "Số bán hôm nay" → không nhãn`);
    s = 'W3 tab Bán hôm nay';
    await pg.fill('#q', ''); await w(300);
    await pg.locator('[data-tab=td]').click(); await w(500);
    await pg.fill('#q', `giá vừa bán ${W} ${T}`); await w(800);
    ok(/Hôm nay: 6 cái · 4 HĐ/.test(await tile(a).getByTestId('t-hn').innerText().catch(() => '')), `${W}: tab Bán hôm nay: 6 cái · 4 HĐ`);
    ok(await tile(a).getByTestId('t-vb').count() === 1, `${W}: tab có giá vừa bán`);
    ok(/^3 giá: 38\.000–45\.000/.test(await tile(a).getByTestId('t-lv').innerText().catch(() => '')), `${W}: chip "3 giá: 38.000–45.000"`);
    ok(!(await tile(b).getByTestId('t-lv').count()), `${W}: 1 mức giá → không chip`);
    ok(!(await lay()), `${W}: tab không tràn`);
    await tile(a).getByTestId('t-lv').click(); await w(500);
    const box = await pg.getByTestId('lv-box').innerText().catch(() => '');
    ok(/Người bán: Lan \(1\), Cô Hoa \(1\)|Người bán: Cô Hoa \(1\), Lan \(1\)/.test(box) && /sửa giá/.test(box) && /Thợ/.test(box), `${W}: bảng giá hôm nay có người bán + sửa giá + nhóm Thợ`);
    ok(!(await lay()), `${W}: bảng giá không tràn`);
    await esc(); await pg.fill('#q', '');
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
