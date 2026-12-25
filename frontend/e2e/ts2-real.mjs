/* TS-2 POS ô lưới: tìm và hiện thông số kỹ thuật trên MÁY CHỦ THẬT ("đồng ý" 2026-12-06, wireframe ts-2.html W1–W5) · 1280 / 390 / 320. Hàng, số là ví dụ.
   gõ thông số theo mẫu → ra hàng + dòng "Thông số: Nhãn giá trị" (chữ khớp đậm; điện thoại bỏ "Thông số:") · dòng ngoài mẫu theo nhãn của nó · số "7.2" = "7,2" ·
   thông số riêng loại → tách ô loại (2 ≠ 12) · khớp tên thì không thêm dòng · quy cách 1 dòng cắt … · Hiển thị "Thông số chính trên ô" · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, C = await call('GET', 'catalog');
const cat = C.products.find((p) => p.id === 'keo').cat;
const K = { ll: 'l2' + T, voi: 'v2' + T, ip: 'i2' + T };
await call('PUT', 'catalog/settings/attrDefs', [...C.attrDefs, { key: K.ll, label: 'Lưu lượng', kind: 'so', unit: 'L/phút', values: [] }, { key: K.voi, label: 'Số vòi', kind: 'so', unit: 'vòi', values: [] },
  { key: K.ip, label: 'Chống nước', values: ['IPX4', 'IPX5'], codes: { IPX4: 'X4', IPX5: 'X5' } }]);
const flat = (cs) => cs.flatMap((c) => [c, ...flat(c.children ?? [])]);
const tree = C.cats, cc = flat(tree).find((c) => c.id === cat); cc.cfg = { ...(cc.cfg ?? {}), ts: [{ k: K.ll, good: 'hi', main: true }, { k: K.voi, good: 'hi', main: true }, { k: K.ip, good: 'ord', o: ['IPX5', 'IPX4'] }] };
await call('PUT', 'catalog/cats', tree);
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, ...o });
const A = 'q2a' + T, V = 'q2v' + T, NA = `Máy thổi khí Hai ${T}`, NV = `Máy sục khí Bốn ${T}`, ON = `êmru${T}`;
await call('POST', 'catalog/products', P({ id: A, code: A.toUpperCase(), name: NA, base: 320000, spec: 'Vỏ nhựa ABS, dây dẫn khí 1,8m, kèm 2 đá sủi, đổi mới 30 ngày nếu lỗi do nhà sản xuất',
  ts: { [K.ll]: 7.2, [K.voi]: 2, [K.ip]: 'IPX4', '+Ghi chú máy': `chạy ${ON}, ít nóng` } }));
await call('POST', 'catalog/products', P({ id: V, code: V.toUpperCase(), name: NV, base: 0,
  variants: { attrs: [{ key: 'mau', label: 'Màu', values: ['Trắng', 'Đen', 'Xám'] }], price: { 'Trắng': 300000, 'Đen': 400000, 'Xám': 900000 },
    ov: { 'Trắng': { ts: { [K.voi]: 2, [K.ll]: 7.2 } }, 'Đen': { ts: { [K.voi]: 4, [K.ll]: 10 } }, 'Xám': { ts: { [K.voi]: 12 } } } } }));
await call('POST', 'inventory/adjust', { why: 'e2e ts2', lines: [{ pid: A, vid: '', v: 5 }, { pid: V, vid: 'Trắng', v: 5 }, { pid: V, vid: 'Đen', v: 5 }, { pid: V, vid: 'Xám', v: 5 }] });
const br = await chromium.launch(), errs = [];
for (const W of (process.env.WS || '1280,390,320').split(',').map(Number)) {
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const q = async (s) => { await pg.fill('#q', s); await w(700); };
  const tile = (id) => pg.locator(`[data-pid="${id}"]:not([data-testid=kid])`).first();
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200); await esc();

    s = 'W1 thông số theo mẫu';
    await q(`ipx4 ${T}`);
    const t1 = await tile(A).getByTestId('t-ts').innerText().catch(() => '');
    ok(/Chống nước IPX4/.test(t1) && (await tile(A).locator('[data-testid=t-ts] b').innerText()) === 'IPX4' && (ph ? !/^Thông số/.test(t1) : /^Thông số: /.test(t1)),
      `${W}: gõ "ipx4" → ra hàng, dòng "${t1}" (chữ khớp đậm${ph ? ', điện thoại bỏ "Thông số:"' : ''})`);
    await q(`${T} 7.2`);
    ok(/Lưu lượng 7,2 L\/phút/.test(await tile(A).getByTestId('t-ts').innerText().catch(() => '')), `${W}: gõ "7.2" → khớp "7,2 L/phút"`);
    await q(ON);
    const t2 = await tile(A).getByTestId('t-ts').innerText().catch(() => '');
    ok(/^Ghi chú máy: chạy /.test(t2) && await tile(A).getByTestId('t-ts').getAttribute('data-k') === 'ngoai', `${W}: dòng ngoài mẫu → "${t2}"`);
    await q(`Hai ${T}`);
    ok(await tile(A).isVisible() && !(await tile(A).getByTestId('t-ts').count()), `${W}: khớp tên → không thêm dòng thông số`);

    s = 'W3 quy cách 1 dòng';
    await pg.getByTestId('dsp').click(); await w(300); await pg.getByTestId('dsp-ts').uncheck(); await w(200); await kb.press('Escape'); await w(400); /* POS-20: Chủ bật sẵn thông số chính */
    const qc = await tile(A).getByTestId('t-qc').evaluate((e) => ({ h: e.getBoundingClientRect().height, cut: [e, ...e.querySelectorAll('*')].some((x) => x.scrollWidth > x.clientWidth) }));
    ok(qc.h < 24 && qc.cut, `${W}: quy cách dài → 1 dòng (${Math.round(qc.h)}px), cắt …`);
    await pg.getByTestId('dsp').click(); await w(300); await pg.getByTestId('dsp-ts').check(); await w(200); await kb.press('Escape'); await w(400);
    const m = await tile(A).getByTestId('t-tsm').innerText().catch(() => '');
    ok(m === '7,2 L/phút · 2 vòi', `${W}: bật "Thông số chính trên ô" → "${m}"`);
    await q(`ipx4 ${T}`);
    ok(!(await tile(A).getByTestId('t-tsm').count()) && await tile(A).getByTestId('t-ts').count() === 1, `${W}: đang tìm khớp → dòng khớp thay chỗ dòng thông số chính`);
    await pg.getByTestId('dsp').click(); await w(300); await pg.getByTestId('dsp-ts').uncheck(); await kb.press('Escape'); await w(300);

    s = 'W2 tách ô loại';
    await q(`Bốn ${T} 2 vòi`);
    const ks = await pg.locator(`[data-testid=kid][data-pid="${V}"]`).evaluateAll((es) => es.map((e) => e.dataset.vid));
    const kt = await pg.locator(`[data-testid=kid][data-pid="${V}"][data-vid="Trắng"] [data-testid=kid-ts]`).innerText().catch(() => '');
    ok(ks.join(',') === 'Trắng' && /Số vòi 2/.test(kt) && /7,2 L\/phút/.test(kt), `${W}: "2 vòi" → chỉ ô loại ${ks.join(',') || '—'} (không lấy loại 12 vòi), dòng "${kt}"`);
    await q(`Bốn ${T} 10`);
    const k2 = await pg.locator(`[data-testid=kid][data-pid="${V}"]`).evaluateAll((es) => es.map((e) => e.dataset.vid));
    ok(k2.join(',') === 'Đen', `${W}: "10" → ô loại ${k2.join(',') || '—'}`);

    s = 'giao diện';
    await q(`ipx4 ${T}`);
    ok(!(await lay()), `${W}: không tràn ngang`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/ts2-${W}.png` });
  } catch (e) { ok(false, `${W} ${s}: lỗi ${String(e.message).split('\n').slice(0, 3).join(' ')}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/ts2-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `TS-2: ${fail} FAIL` : 'TS-2: tất cả đạt'); process.exit(fail ? 1 : 0);
