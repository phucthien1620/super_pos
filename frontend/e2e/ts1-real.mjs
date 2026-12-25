/* TS-1 đợt 1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-29, ts-1.html), 1280 / 390 / 320. Hàng, số là ví dụ (máy thổi khí).
   W1 Nhóm hàng › cột Thông số: mẫu hiện đủ trường, đổi Chính → máy chủ · W2 hồ sơ hàng › Thông số: Dán thông số (khớp tên + tên khác, dòng ngoài mẫu) → Lưu → máy chủ
   · W3 So sánh (Hàng hoá tick 2 hàng; POS hộp thông tin → So sánh → khay): ô tốt hơn có ✓, Chỉ dòng khác nhau, điện thoại dạng thẻ · không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE, selAct } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, C = await call('GET', 'catalog');
const cat = C.products.find((p) => p.id === 'keo').cat;
const K = { ll: 'll' + T, voi: 'voi' + T, ip: 'ip' + T, on: 'on' + T };
await call('PUT', 'catalog/settings/attrDefs', [...C.attrDefs, { key: K.ll, label: 'Lưu lượng', kind: 'so', unit: 'L/phút', values: [] }, { key: K.voi, label: 'Số vòi', kind: 'so', unit: 'vòi', values: [] }, { key: K.on, label: 'Độ ồn', kind: 'so', unit: 'dB', values: [] },
  { key: K.ip, label: 'Chống nước', values: ['IPX7', 'IPX5', 'IPX4'], codes: { IPX7: 'X7', IPX5: 'X5', IPX4: 'X4' } }]);
const flat = (cs) => cs.flatMap((c) => [c, ...flat(c.children ?? [])]);
const tree = C.cats; flat(tree).find((c) => c.id === cat).cfg = { ...(flat(tree).find((c) => c.id === cat).cfg ?? {}), ts: [{ k: K.ll, good: 'hi', main: true }, { k: K.voi, good: 'hi', al: 'Đầu ra' }, { k: K.ip, good: 'ord', o: ['IPX7', 'IPX5', 'IPX4'] }] };
await call('PUT', 'catalog/cats', tree);
const P = (o) => ({ alias: '', spec: '', brand: '', barcode: '', cat, floor: 0, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, ...o });
const A = `Máy thổi khí A ${T}`, B = `Máy thổi khí B ${T}`;
await call('POST', 'catalog/products', P({ id: 'tsa' + T, code: 'TSA' + T, name: A, base: 320000, ts: { [K.ll]: 7.2, [K.voi]: 2, [K.ip]: 'IPX4', [K.on]: 40 }, spec: 'Vỏ nhựa ABS' }));
await call('POST', 'catalog/products', P({ id: 'tsb' + T, code: 'TSB' + T, name: B, base: 210000, ts: { [K.ll]: 3.6, [K.voi]: 1, [K.ip]: 'IPX5' } }));
const one = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const id = `tsc${W}${T}`;
  await call('POST', 'catalog/products', P({ id, code: id.toUpperCase(), name: `Máy thổi khí C ${W} ${T}`, base: 260000 }));
  const ph = W < 640, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(W < 500 ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const mdl = () => pg.evaluate(() => { const m = [...document.querySelectorAll('[data-modal]')].pop(); return !m || m.scrollWidth <= m.clientWidth + 1; });
  let s = '';
  try {
    s = 'đăng nhập';
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(900); await esc();
    if (W === 1280) {
      s = 'W1 mẫu nhóm';
      await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1200);
      await (await pg.getByTestId('tab-dm').isVisible() ? pg.getByTestId('tab-dm') : pg.getByTestId('tab-ph')).click(); await pg.getByTestId('tab-nhom').click(); await w(500);
      await pg.locator(`tr[data-cat="${cat}"] [data-testid=c-ct]`).click(); await pg.getByTestId('c-ts').click(); /* HHO-2 D: trong Chi tiết */ await pg.waitForSelector('[data-testid=tt-tpl]'); await w(300);
      const rs = await pg.locator('[data-testid=tt-rows] tbody tr[data-tk]').allInnerTexts();
      ok(rs.length === 3 && rs[0].includes('Lưu lượng') && rs[0].includes('Số · L/phút') && rs[2].includes('Chọn: IPX4') && await pg.locator(`tr[data-tk="${K.ip}"] input[aria-label^="Thứ tự"]`).inputValue() === 'IPX7, IPX5, IPX4', `${W}: Mẫu thông số: 3 trường, kiểu + đơn vị (${rs.join(' / ').replace(/\s+/g, ' ')})`);
      await pg.locator(`tr[data-tk="${K.voi}"] input[type=checkbox]`).check(); await pg.click('#tt-save'); await w(2500);
      const cf = flat((await call('GET', 'catalog')).cats).find((c) => c.id === cat).cfg.ts;
      ok(cf.find((f) => f.k === K.voi)?.main === true && cf.find((f) => f.k === K.voi)?.al === 'Đầu ra', `${W}: Lưu mẫu → máy chủ (Số vòi thành Chính, giữ tên khác)`);
    }
    s = 'W2 hồ sơ hàng';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(800); await esc();
    await pg.evaluate((x) => { location.hash = '#/hang-hoa?ed=' + x; }, id); await pg.waitForSelector('#e-save', { timeout: 30000 }); await w(800);
    const hb = pg.locator('[data-card="7"] h3 button');
    if (await hb.getAttribute('aria-expanded') !== 'true') { await hb.click(); await w(400); }
    ok(await pg.locator('[data-testid=e-ts] [data-ts]').count() === 3, `${W}: khung Thông số hiện 3 ô theo mẫu nhóm`);
    await pg.click('#e-ts-paste'); await pg.fill('#e-ts-txt', 'Lưu lượng: 6 L/phút · Đầu ra 2 vòi · Chống nước ipx5 · Màu vỏ: đen'); await w(300);
    ok(await pg.locator('[data-pv]').count() === 3 && await pg.locator('[data-miss]').count() === 1, `${W}: Dán: đọc được 3 trường ("Đầu ra" = Số vòi), 1 dòng không khớp`);
    await pg.locator('[data-miss] input[type=checkbox]').check();
    ok(await mdl(), `${W}: hộp Dán không tràn`);
    await pg.click('#e-ts-apply'); await w(300);
    ok(!(await lay()), `${W}: khung Thông số không tràn`);
    await pg.click('#e-save'); await w(1800);
    const ts = (await one(id)).ts;
    ok(ts?.[K.ll] === 6 && ts?.[K.voi] === 2 && ts?.[K.ip] === 'IPX5' && ts?.['+Màu vỏ'] === 'đen', `${W}: Lưu → máy chủ ${JSON.stringify(ts)}`);
    s = 'xoá dòng ngoài mẫu'; /* lỗi 2026-11-30: bấm xoá dòng, Lưu → mở lại vẫn còn (máy khách giữ dòng cũ) */
    const reopen = async () => { await pg.evaluate(() => { location.hash = '#/'; }); await w(800); await esc();
      await pg.evaluate((x) => { location.hash = '#/hang-hoa?ed=' + x; }, id); await pg.waitForSelector('#e-save', { timeout: 30000 }); await w(800);
      if (await hb.getAttribute('aria-expanded') !== 'true') { await hb.click(); await w(400); } };
    await reopen(); await pg.getByRole('button', { name: 'Bỏ dòng Màu vỏ' }).click(); await w(200); await pg.click('#e-save'); await w(1800); await reopen();
    ok(!(await one(id)).ts['+Màu vỏ'] && await pg.locator('[data-ts="+Màu vỏ"]').count() === 0, `${W}: xoá dòng ngoài mẫu + Lưu → mất ở máy chủ và khi mở lại`);
    s = 'thứ tự dòng'; /* 2026-11-30 "DUYỆT MÔ TẢ": ↑ ↓ · Alt+↑ ↓ · Theo mẫu nhóm, lưu riêng hàng (tso) */
    const ord = () => pg.locator('[data-testid=e-ts] [data-ts]').evaluateAll((a) => a.map((x) => x.getAttribute('data-ts')));
    const o0 = await ord(); await pg.locator(`[data-dn="${o0[0]}"]`).click(); await w(200);
    await pg.focus(`[id="e-ts-${o0[2]}"]`); await kb.press('Alt+ArrowUp'); await w(200);
    const o1 = await ord();
    ok(o1.join() === [o0[1], o0[2], o0[0]].join() && await pg.evaluate((k) => document.activeElement?.id === 'e-ts-' + k, o0[2]), `${W}: ↓ rồi Alt+↑ đổi thứ tự (${o1.join(' › ')}), con trỏ giữ ở ô`);
    await pg.click('#e-save'); await w(1800); await reopen();
    ok((await one(id)).tso?.join() === o1.join() && (await ord()).join() === o1.join(), `${W}: Lưu → máy chủ + mở lại đúng thứ tự riêng`);
    if (W === 1280) { await pg.click('#e-ts-reord'); await pg.click('#e-save'); await w(1800); await reopen();
      ok((await one(id)).tso == null && (await ord()).join() === o0.join(), `${W}: Theo mẫu nhóm → bỏ thứ tự riêng`); }
    ok(!(await lay()), `${W}: nút ↑ ↓ không tràn`);
    await esc();
    s = 'W3 so sánh';
    if (!ph) {
      await pg.evaluate(() => { location.hash = '#/'; }); await w(800); await esc();
      await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(1200);
      await pg.fill('#q', 'Máy thổi khí ' + T); await w(800);
      for (const n of [A, B]) await pg.locator(`[aria-label="Chọn ${n}"]`).first().check();
      await selAct(pg, 'sel-cmp'); await pg.waitForSelector('[data-testid=cmp]'); await w(400);
      const r = async (k) => pg.locator(`[data-cr="${k}"] td`).allInnerTexts();
      const ll = await r(K.ll), gia = await r('_gia');
      ok(ll[1].startsWith('7,2 L/phút') && await pg.locator(`[data-cr="${K.ll}"] td`).nth(1).locator('[aria-label="tốt hơn"]').count() === 1 && await pg.locator(`[data-cr="${K.ll}"] td`).nth(2).locator('[aria-label="tốt hơn"]').count() === 0,
        `${W}: so sánh: lưu lượng cao hơn có ✓ (${ll.join(' | ')})`);
      ok(gia[2].includes('210.000') && await pg.locator('[data-cr="_gia"] td').nth(2).locator('[aria-label="tốt hơn"]').count() === 1 && await pg.locator('[data-cr="_pu"]').count() === 1, `${W}: giá rẻ hơn có ✓, có dòng Giá / 1 L/phút`);
      ok((await pg.locator(`[data-cr="${K.on}"] td`).allInnerTexts())[1]?.startsWith('40 dB') && (await pg.locator('[data-cr="_spec"] td').allInnerTexts())[1] === 'Vỏ nhựa ABS', `${W}: so sánh hiện cả trường ngoài mẫu nhóm (Độ ồn) + Quy cách chữ`);
      const n0 = await pg.locator('[data-cr]').count(); await pg.check('#cmp-diff'); await w(200);
      ok(await pg.locator('[data-cr]').count() < n0 && await pg.locator('[data-cr="_bh"]').count() === 0, `${W}: Chỉ dòng khác nhau: ẩn Bảo hành (giống nhau)`);
      ok(await mdl() && !(await pg.evaluate(() => /\d{1,3}(\.\d{3})+ ?đ? ?vốn/i.test(document.querySelector('[data-testid=cmp]').innerText))), `${W}: hộp So sánh không tràn, không có vốn`);
      await esc();
      await pg.evaluate((x) => document.getElementById(x)?.click(), 'qv_tsa' + T); await w(500);
      ok(/Lưu lượng: 7,2 L\/phút/.test(await pg.getByTestId('qv-ts').innerText()), `${W}: Xem nhanh có khối Thông số`);
    }
    s = 'POS so sánh';
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
    { /* người dùng 2026-12-01: Thêm ▾ › So sánh hàng còn báo "làm ở vòng sau" → mở hộp So sánh, ô gõ hàng mở sẵn */
      await pg.getByTestId('p-more').click(); await w(200); await pg.getByTestId('p-cmp').click(); await pg.waitForSelector('[data-testid=cmp]'); await w(300);
      ok(await pg.locator('#cmp-add').count() === 1 && !/vòng sau/.test(await pg.locator('body').innerText()), `${W}: Thêm ▾ › So sánh hàng mở hộp, ô gõ hàng mở sẵn`);
      for (const n of [A, B]) { await pg.fill('#cmp-add', n.slice(0, 18)); await w(500); await kb.press('Enter'); await w(300); }
      ok(/So sánh · 2 hàng/.test(await pg.locator('[data-modal]').last().innerText()) && await pg.locator(`[data-cr="${K.ll}"]`).count() === 1, `${W}: gõ 2 hàng ngay trong hộp → so sánh 2 hàng`);
      await esc(); if (await pg.getByLabel('Bỏ khay so sánh').count()) { await pg.getByLabel('Bỏ khay so sánh').click(); await w(200); }
    }
    for (const n of [A, B]) {
      await pg.fill('#q', n); await w(700);
      if (ph) { const t = pg.locator('[data-pid]').filter({ hasText: n }).first(); await t.dispatchEvent('contextmenu'); } else await pg.locator('[data-pid]').filter({ hasText: n }).first().click({ button: 'right' });
      await w(300);
      if (n === B) { /* 2026-11-30: chọn so sánh ngay ở menu ô, không mở hộp thông tin */
        await pg.getByRole('menuitem', { name: 'Thêm vào so sánh' }).click(); await w(300);
        ok(await pg.locator('[data-pid]').filter({ hasText: n }).first().locator('[data-testid=t-cmp]').count() === 1 && /vào so sánh \(2\/4\)/.test(await pg.locator('body').innerText()), `${W}: menu ô → Thêm vào so sánh (2/4), ô có dấu so sánh`);
        continue;
      }
      await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await pg.waitForSelector('[data-testid=if-cmp]');
      if (n === A) { /* 2026-11-30 dấu tích Hiện: mặc định tắt, máy nhớ */
        ok(!(await pg.locator('[data-testid=if-ts]').count()) && !(await pg.locator('[data-testid=if-bh]').count()), `${W}: hộp thông tin: mặc định ẩn Bảo hành / Thông số`);
        await pg.check('#if-sh-ts'); await pg.check('#if-sh-bh'); await w(200);
        ok(/Lưu lượng\s*7,2 L\/phút/.test(await pg.getByTestId('if-ts').innerText()) && /Thời hạn/.test(await pg.getByTestId('if-bh').innerText()), `${W}: tích → hiện THÔNG SỐ + BẢO HÀNH`);
        ok(await mdl() && !(await lay()), `${W}: hộp thông tin không tràn khi mở thêm mục`);
      }
      await pg.getByTestId('if-cmp').click(); await w(200); await esc();
    }
    if (!ph) { /* Alt+Shift+S ở ô đang viền: thêm rồi bỏ */
      await pg.fill('#q', `Máy thổi khí C ${W} ${T}`); await w(800);
      await kb.press('Alt+Shift+S'); await w(300);
      const c3 = (await pg.locator('#cmp-open').innerText()).includes('So sánh (3)');
      await kb.press('Alt+Shift+S'); await w(300);
      ok(c3 && (await pg.locator('#cmp-open').innerText()).includes('So sánh (2)'), `${W}: Alt+Shift+S ô đang viền → thêm (3) rồi bỏ (2)`);
    }
    await pg.fill('#q', A); await w(700); await pg.locator('[data-pid]').filter({ hasText: A }).first().click({ button: 'right' }).catch(() => {}); await w(300);
    if (ph) { await esc(); await pg.locator('[data-pid]').filter({ hasText: A }).first().dispatchEvent('contextmenu'); await w(300); }
    await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await pg.waitForSelector('[data-testid=if-cmp]');
    ok(await pg.isChecked('#if-sh-ts') && await pg.locator('[data-testid=if-ts]').count() === 1, `${W}: mở lại hộp thông tin → vẫn nhớ dấu tích`); await esc();
    await pg.fill('#q', ''); await w(300);
    ok((await pg.locator('#cmp-open').innerText()).includes('So sánh (2)'), `${W}: POS: khay "So sánh (2)"`);
    await pg.click('#cmp-open'); await pg.waitForSelector('[data-testid=cmp]'); await w(400);
    if (ph) {
      ok(await pg.locator('[data-testid=cmp] [role=tab]').count() === 2 && !(await pg.locator('[data-testid=cmp-t]').count()) && await pg.locator(`[data-cr="${K.ll}"]`).count() === 1, `${W}: điện thoại: tab hàng + mỗi trường một thẻ`);
      await pg.locator('[data-testid=cmp] [role=tab]').nth(1).click(); await w(200);
      ok((await pg.locator(`[data-cr="${K.ll}"]`).innerText()).includes('3,6'), `${W}: chọn tab hàng B → giá trị B to`);
    }
    ok(await mdl() && !(await lay()), `${W}: So sánh ở POS không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/ts1-${W}.png` });
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.slice(0, 300).replace(/\n/g, ' ')}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
