/* POS-16 toàn bộ thông số trên ô hàng POS trên MÁY CHỦ THẬT ("đồng ý" 2026-12-07, wireframe pos-16.html W1–W4) · 1280 / 390 / 320. Hàng, số là ví dụ.
   nút "Thông số" Alt+F (aria-pressed, toast, máy nhớ sau F5) · khối giữa tên và giá: Quy cách → mẫu nhóm → ngoài mẫu; máy tính 2 cột 8 dòng, điện thoại nối liền 4 trường ·
   "+n trường" mở Thông tin hàng phần Thông số · ô cha nhiều loại "Riêng từng loại" 6 / điện thoại 2 + "+n loại" mở hộp chọn · ô loại đủ thông số, chữ khớp gạch dưới ·
   hàng không thông số: ô như cũ · Hiển thị có dòng tương ứng · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, C = await call('GET', 'catalog');
const cat = C.products.find((p) => p.id === 'keo').cat;
const K = { d: 'd6' + T, p: 'p6' + T };
await call('PUT', 'catalog/settings/attrDefs', [...C.attrDefs, { key: K.d, label: 'Đường kính', kind: 'so', unit: 'mm', values: [] }, { key: K.p, label: 'Áp lực', values: [] }]);
const flat = (cs) => cs.flatMap((c) => [c, ...flat(c.children ?? [])]);
const tree = C.cats, cc = flat(tree).find((c) => c.id === cat); cc.cfg = { ...(cc.cfg ?? {}), ts: [{ k: K.d, main: true }, { k: K.p }] };
await call('PUT', 'catalog/cats', tree);
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, ...o });
const A = 'q6a' + T, V = 'q6v' + T, N = 'q6n' + T;
const ex = Object.fromEntries(['Màu', 'Tiêu chuẩn', 'Xuất xứ', 'Chiều dài', 'Nối', 'Dùng cho', 'Bảo quản', 'Đóng gói'].map((l, i) => ['+' + l, `giá trị ${i + 1}`]));
await call('POST', 'catalog/products', P({ id: A, code: A.toUpperCase(), name: `Ống nhựa Sáu ${T}`, base: 12500, spec: 'cây 4m', ts: { [K.d]: 21, [K.p]: 'PN10', ...ex } })); /* 11 trường */
const cs = ['Ø21', 'Ø27', 'Ø34', 'Ø42', 'Ø49', 'Ø60', 'Ø75', 'Ø90'];
await call('POST', 'catalog/products', P({ id: V, code: V.toUpperCase(), name: `Ống nhiều cỡ Sáu ${T}`, base: 0, spec: 'cây 4m', ts: { '+Màu': 'Xám' },
  variants: { attrs: [{ key: 'co', label: 'Cỡ', values: cs }], price: Object.fromEntries(cs.map((c, i) => [c, 12000 + i * 1000])),
    ov: Object.fromEntries(cs.map((c, i) => [c, { ts: { [K.p]: 'PN' + (i + 8), '+Độ dày': `${i + 1},5 mm` } }])) } }));
await call('POST', 'catalog/products', P({ id: N, code: N.toUpperCase(), name: `Băng keo Sáu ${T}`, base: 6000 }));
await call('POST', 'inventory/adjust', { why: 'e2e pos16', lines: [{ pid: A, vid: '', v: 5 }, { pid: N, vid: '', v: 5 }, ...cs.map((c) => ({ pid: V, vid: c, v: 5 }))] });

const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const q = async (s) => { await pg.fill('#q', s); await w(700); };
  const tile = (id) => pg.locator(`[data-pid="${id}"]:not([data-testid=kid])`).first();
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const vis = (loc) => loc.evaluateAll((es) => es.filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'none').map((e) => e.innerText.trim()));
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200); await esc();

    s = 'W1 nút bật / tắt';
    const b = pg.getByTestId('p-fa');
    ok(await b.getAttribute('aria-pressed') === 'false' && (!ph || (await b.boundingBox()).height >= 44), `${W}: nút "Thông số" mặc định tắt${ph ? ', cao ≥ 44px' : ''}`);
    await q(`Sáu ${T}`);
    ok(!(await pg.getByTestId('t-tsa').count()), `${W}: tắt → không có khối thông số`);
    if (ph) await b.click(); else { await pg.focus('#q'); await kb.press('Alt+f'); }
    await w(400);
    const toast = (await pg.locator('[role=status]').allTextContents()).join(' ');
    ok(await b.getAttribute('aria-pressed') === 'true' && toast.includes('Thông số trên ô: bật'), `${W}: ${ph ? 'chạm' : 'Alt+F (đang ở ô tìm)'} → bật, toast`);

    s = 'W1 khối thông số';
    const ta = tile(A).getByTestId('t-tsa');
    const ls = await vis(ta.locator('[title]').filter({ hasNot: pg.locator('u') }));
    ok(ls[0]?.startsWith('Quy cách') && ls.some((x) => /Đường kính/.test(x)), `${W}: thứ tự Quy cách → mẫu nhóm → ngoài mẫu (${ls.slice(0, 3).join(' | ')})`);
    const geo = await tile(A).evaluate((t) => { const r = (s) => t.querySelector(s).getBoundingClientRect(), a = r('[data-testid=t-tsa]'); return { up: a.top >= r('[data-testid=t-name]').bottom - 1, dn: a.bottom <= r('[data-testid=t-ft]').top + 1 }; });
    ok(geo.up && geo.dn, `${W}: khối nằm giữa tên và giá`);
    const nv = (await vis(ta.locator(':scope > div').first().locator(':scope > span'))).length / 2, more = await vis(ta.getByTestId('t-tsn'));
    ok(nv === (ph ? 4 : 8) && more.join() === (ph ? '+7 trường' : '+3 trường'), `${W}: hiện ${nv} trường + "${more.join()}"`);
    const two = await ta.locator(':scope > div').first().evaluate((e) => getComputedStyle(e).display);
    ok(ph ? two !== 'grid' : two === 'grid', `${W}: ${ph ? 'điện thoại nối liền' : 'máy tính 2 cột Nhãn | Giá trị'} (${two})`);
    ok(!(await tile(A).getByTestId('t-tsm').count()) && !(await tile(N).getByTestId('t-tsa').count()), `${W}: hàng không thông số giữ ô cũ, không dòng "thông số chính"`);
    await ta.getByTestId('t-tsn').filter({ visible: true }).click(); await w(500);
    ok(await pg.getByTestId('if-ts').isVisible(), `${W}: "+n trường" → Thông tin hàng, phần Thông số`);
    await esc();

    s = 'W2 nhiều loại';
    const tv = tile(V).getByTestId('t-tsa');
    const km = await vis(tv.getByTestId('t-tsn'));
    ok(await tv.getByTestId('t-tsk').isVisible() && km.join() === (ph ? '+6 loại' : '+2 loại'), `${W}: ô cha "Riêng từng loại" + "${km.join()}"`);
    await tv.getByTestId('t-tsn').filter({ visible: true }).click(); await w(500);
    ok(await pg.locator('[data-modal]').count() > 0, `${W}: "+n loại" mở hộp chọn loại`);
    await esc();
    await q(`Sáu ${T} pn10`);
    const kt = pg.locator(`[data-testid=kid][data-pid="${V}"]`);
    const kx = await kt.first().getByTestId('t-tsa').innerText().catch(() => '');
    ok(await kt.count() === 1 && /Màu/.test(kx) && /3,5 mm/.test(kx) && (await kt.first().locator('[data-testid=t-tsa] u').innerText().catch(() => '')).toLowerCase() === 'pn10',
      `${W}: ô loại đủ thông số (chung + riêng), chữ khớp gạch dưới`);
    ok(!(await lay()), `${W}: không tràn ngang`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pos16-${W}.png` });

    s = 'W4 nhớ + Hiển thị';
    await pg.reload(); await w(1500); await esc();
    ok(await pg.getByTestId('p-fa').getAttribute('aria-pressed') === 'true', `${W}: F5 vẫn bật (máy nhớ)`);
    await pg.getByTestId('dsp').click(); await w(300);
    ok(await pg.getByTestId('dsp-fa').isChecked(), `${W}: Hiển thị có dòng "Toàn bộ thông số" đang tích`);
    await pg.getByTestId('dsp-fa').uncheck(); await kb.press('Escape'); await w(300);
    await q(`Sáu ${T}`);
    ok(!(await pg.getByTestId('t-tsa').count()) && await pg.getByTestId('p-fa').getAttribute('aria-pressed') === 'false', `${W}: bỏ tích → tắt`);
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/pos16-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `POS-16: ${fail} FAIL` : 'POS-16: tất cả đạt'); process.exit(fail ? 1 : 0);
