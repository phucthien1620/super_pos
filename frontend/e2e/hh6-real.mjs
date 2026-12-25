/* HH-6 trên MÁY CHỦ THẬT ("đồng ý HH-6C1…C5", wireframe hang-hoa-6.html · t114):
   tên phụ dưới tên sửa tại ô · Xếp (máy nhớ) + cột Giá đổi + mốc / lịch sử giá · Đang bán tách Ngừng bán (dòng nhắc) · Bỏ qua tem · Chuyển kệ · Quản lý kệ (đổi tên / gộp)
   · Không bán ở POS · hàng tạm: gợi ý giá lần trước (dùng lại mã TMP) + Thành hàng bán (mã chuẩn mới) · điện thoại: Xếp trong Lọc, "giá … " đầu dòng phụ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE, edPg, selAct } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, K = 'HH6' + T, KA = 'KA' + T, KB = 'KB' + T;
const P = (o) => ({ alias: '', spec: '', brand: '', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, cat: 'dn-van', costFix: 1000, ...o });
await call('POST', 'catalog/products', P({ id: 'ha' + T, code: 'HA' + T, name: K + ' Vòi A', base: 10000, shelf: KA }));
await call('POST', 'catalog/products', P({ id: 'hb' + T, code: 'HB' + T, name: K + ' Vòi B', alias: 'vòi bê ' + T, spec: 'ren 21 mm', base: 20000, shelf: KB }));
await call('POST', 'catalog/products', P({ id: 'hn' + T, code: 'HN' + T, name: K + ' Vòi cũ', base: 9000, st: 'ngung' }));
await call('POST', 'sales/customers', { id: 'c6' + T, name: 'Anh Sáu ' + T, type: 'than', member: false, group: 'Lẻ', phone: '0903 66' + String(T).padStart(5, '0').slice(-4), limit: 0 });
const FR = (n, p) => ({ name: n, unit: 'chai', qty: 1, price: p });
const od = await call('POST', 'docs', { uid: 'h6' + T, kind: 'order', cid: 'c6' + T, lines: [], free: [FR(K + ' Keo 502', 15000), FR(K + ' Bản lề', 35000)], dep: 0, b1: 'none' });
const [t1, t2] = od.doc.lines.map((l) => l.pid);
const prod = async (id) => (await call('GET', 'catalog')).products.find((x) => x.id === id);

const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await edPg(ctx), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  if (ph) await ctx.addInitScript(() => { try { localStorage.removeItem('spos.hh.view'); } catch { /* */ } });
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const txt = (s) => pg.locator(s).first().innerText().catch(() => '');
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const go = async (h) => { await pg.evaluate((h) => { location.hash = h; }, h); await w(1200); await esc(); };
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1800); await esc();
    if (ph) {
      await pg.fill('#q', K); await w(500);
      await pg.click('#b-lo'); await w(300);
      ok(await pg.locator('[role=radiogroup][aria-label="Xếp theo"] [data-srt]').count() === 4, `${W}: Lọc có Xếp theo (4 cách) ở đầu`);
      await pg.click('[data-srt=gia]'); await pg.click('[data-testid=lo-ok]'); await w(400);
      ok(/^giá /.test(await txt('#sp-l [data-testid=gd]')), `${W}: xếp Giá lâu chưa đổi → "giá …" đầu dòng phụ`);
      ok(await noH(), `${W}: không cuộn ngang`);
      await pg.click('#b-lo'); await w(300); await pg.click('[data-srt=ten]'); await pg.click('[data-testid=lo-ok]'); await w(300);
      await ctx.close(); continue;
    }
    await pg.fill('#q', K); await w(600);
    /* Đang bán tách Ngừng bán */
    ok(!(await pg.locator(`#sp-t tr[data-id="hn${T}"]`).count()) && /1 hàng ngừng bán cũng khớp/.test(await txt('[data-testid=ng-hint]')), `${W}: Đang bán không có hàng ngừng bán, có dòng nhắc`);
    await pg.click('#ng-x'); await w(400);
    ok(await pg.locator(`#sp-t tr[data-id="hn${T}"]`).count() === 1, `${W}: Xem → lọc Ngừng bán`);
    await pg.click('[data-testid=sp-st] >> text=Đang bán'); await w(400);
    /* tên phụ dưới tên */
    /* người dùng 2026-11-21: bật / tắt tên phụ chỉ còn 1 chỗ (Cột ▾); thêm "Thông số nối liền tên" */
    ok(!(await pg.locator('#t-al-d').count()), `${W}: thanh công cụ không còn ô "Tên phụ dưới tên" (chỉ ở Cột ▾)`);
    await pg.click('#b-cols'); await w(300); await pg.check('#col-al'); await w(300);
    await pg.check('#col-sp'); await w(300);
    ok(/· ren 21 mm/.test(await txt(`#sp-t tr[data-id="hb${T}"] [data-testid=sp-in]`)), `${W}: bật "Thông số nối liền tên" → "· ren 21 mm" ngay sau tên hàng`);
    await pg.uncheck('#col-sp'); await w(300);
    ok(!(await pg.locator('[data-testid=sp-in]').count()), `${W}: tắt → không hiện thông số`);
    await pg.click('#b-cols'); await w(300);
    ok(await pg.locator(`#sp-t tr[data-id="hb${T}"] [data-testid=al-row] input`).inputValue() === 'vòi bê ' + T, `${W}: bật "Tên phụ dưới tên" → dòng tên phụ dưới tên (sửa lỗi nút)`);
    await pg.fill(`#sp-t tr[data-id="ha${T}"] input[data-f=alias]`, 'vòi a ' + T); await kb.press('Control+Enter'); await w(1500);
    ok((await prod('ha' + T))?.alias === 'vòi a ' + T, `${W}: sửa tên phụ tại ô, Ctrl+Enter lưu lên máy chủ`);
    /* giá: mốc + Xếp */
    await pg.fill(`#sp-t tr[data-id="hb${T}"] input[data-f=base]`, '21000'); await kb.press('Control+Enter'); await w(1500);
    await pg.selectOption('#f-srt', 'gia'); await w(400);
    ok(/hôm nay/.test(await txt(`#sp-t tr[data-id="hb${T}"] [data-gd]`)), `${W}: Xếp Giá lâu chưa đổi tự hiện cột Giá đổi; vừa đổi giá → "hôm nay"`);
    await pg.reload(); await w(1800); await esc(); await pg.fill('#q', K); await w(500);
    ok(await pg.inputValue('#f-srt') === 'gia' && (await prod('hb' + T))?.pAt, `${W}: Xếp máy nhớ sau tải lại; máy chủ có mốc giá`);
    await pg.selectOption('#f-srt', 'ten'); await w(300);
    await pg.hover(`#sp-t tr[data-id="hb${T}"] td.act`); await pg.locator(`#sp-t tr[data-id="hb${T}"] [aria-label^="Mở hồ sơ"]`).click(); await w(800);
    ok(/Giá bán đổi lần cuối/.test(await txt('[data-testid=e-gd]')), `${W}: hồ sơ ghi mốc đổi giá`);
    await pg.click('#e-gd-ls'); await w(800);
    ok(/20\.000 → 21\.000/.test(await txt('[data-testid=ls-t]')) && /Chủ/.test(await txt('[data-testid=ls-t]')), `${W}: Lịch sử giá: cũ → mới · ai`);
    await kb.press('Escape'); await w(300);
    ok(await pg.evaluate(() => document.activeElement?.id === 'e-gd-ls'), `${W}: Esc đóng lịch sử, con trỏ về nút`);
    await pg.check('#e-nopos'); await pg.click('#e-save'); await w(1800); await esc();
    ok((await prod('hb' + T))?.nopos === true, `${W}: Không bán ở POS lưu lên máy chủ`);
    /* Cần in lại tem: Bỏ qua */
    await pg.fill('#q', K); await w(400);
    await pg.getByTestId('tk-tem').click(); await w(400);
    ok(await pg.locator(`#sp-t tr[data-id="hb${T}"] [data-testid=tem-skip]`).count() === 1, `${W}: đổi giá → Cần in lại tem, dòng có Bỏ qua`);
    await pg.click(`#sp-t tr[data-id="hb${T}"] [data-testid=tem-skip]`); await w(1200);
    ok(!(await pg.locator(`#sp-t tr[data-id="hb${T}"]`).count()) && !(await call('GET', 'catalog')).reprint.some((x) => x.startsWith('hb' + T + '|')), `${W}: Bỏ qua → ra khỏi danh sách (máy chủ)`);
    await pg.click('[data-testid=sp-st] >> text=Đang bán'); await w(400);
    /* Chuyển kệ */
    await pg.check(`#sp-t tr[data-id="ha${T}"] input[type=checkbox]`); await pg.check(`#sp-t tr[data-id="hb${T}"] input[type=checkbox]`); await w(200);
    await selAct(pg, 'sel-ke'); await w(300);
    ok(await pg.evaluate(() => document.activeElement?.id === 'ke-v' && document.activeElement.list?.options.length > 0), `${W}: hộp Chuyển kệ: con trỏ ở ô kệ, có danh sách kệ đã có`);
    await pg.click('#ke-go'); await w(200);
    ok(/Chọn hoặc gõ kệ/.test(await txt('#ke-err')), `${W}: chưa chọn kệ → báo lỗi, không đóng`);
    await pg.fill('#ke-v', KA); await kb.press('Enter'); await w(1500);
    const [a1, b1] = [await prod('ha' + T), await prod('hb' + T)], rp = (await call('GET', 'catalog')).reprint;
    ok(a1.shelf === KA && b1.shelf === KA && rp.includes(`hb${T}|`), `${W}: chuyển 2 hàng sang ${KA}; vào Cần in lại tem (máy chủ)`);
    /* Quản lý kệ: đổi tên rồi gộp */
    await call('PUT', 'catalog/products/ha' + T, { ...a1, shelf: KB }); await pg.reload(); await w(1800); await esc(); await pg.fill('#q', K); await w(400);
    await pg.click('#b-more'); await pg.click('#b-qk'); await w(400);
    ok(await pg.locator(`[data-qk="${KA}"]`).count() === 1 && /1 hàng/.test(await txt(`[data-qn="${KA}"]`)), `${W}: Quản lý kệ: kệ + số hàng`);
    await pg.fill(`[data-qk="${KB}"]`, KB + 'X'); await kb.press('Enter'); await w(1500);
    ok((await prod('ha' + T)).shelf === KB + 'X', `${W}: đổi tên kệ → hàng đổi theo (máy chủ)`);
    await pg.fill(`[data-qk="${KB}X"]`, KA); await kb.press('Enter'); await w(400);
    ok(/Gộp 1 hàng của/.test(await txt('[data-testid=qk-cf]')) && await pg.evaluate(() => document.activeElement?.id === 'qk-yes'), `${W}: trùng kệ có sẵn → hỏi Gộp, con trỏ ở GỘP`);
    await kb.press('Enter'); await w(1500);
    ok((await prod('ha' + T)).shelf === KA && !(await pg.locator(`[data-qk="${KB}X"]`).count()), `${W}: gộp xong: còn một kệ`);
    await pg.click(`[data-qn="${KA}"]`); await w(500);
    ok(/Kệ: /.test(await txt('[data-testid=f-ke]')) && await pg.locator('#sp-t tr[data-id]').count() >= 2, `${W}: bấm số hàng → bảng lọc theo kệ`);
    await pg.click('[data-fc=ke] button'); await w(300);
    /* Hàng tạm: thành hàng bán */
    await pg.fill('#q', K); await pg.click('[data-testid=sp-st] >> text=Hàng tạm'); await w(400);
    ok(/1 lần/.test(await txt(`#sp-t tr[data-id="${t1}"] [data-testid=sold]`)) || /0 lần/.test(await txt(`#sp-t tr[data-id="${t1}"] [data-testid=sold]`)), `${W}: lọc Hàng tạm có cột Đã bán`);
    await pg.click(`#sp-t tr[data-id="${t1}"] [data-testid=tmp-pro]`); await w(400);
    ok(await pg.inputValue('#tp-n') === K + ' Keo 502' && !!(await pg.inputValue('#tp-c')), `${W}: hộp Thành hàng bán điền sẵn tên, gợi ý mã SP`);
    await pg.click('#tp-go'); await w(300);
    ok(/Chọn nhóm/.test(await txt('[data-modal]')), `${W}: chưa chọn nhóm → báo lỗi`);
    await pg.fill('#tp-cat', 'Van'); await w(300); await kb.press('Enter'); await w(200);
    await pg.click('#tp-go'); await w(1800);
    const pr = await prod(t1);
    ok(pr.st === 'ban' && !/^TMP/.test(pr.code) && !!pr.no && !!pr.barcode, `${W}: thành hàng bán: mã ${pr.code} · mã số ${pr.no} · mã vạch ${pr.barcode}`);
    /* POS: không bán ở POS ẩn; hàng tự do gợi ý hàng tạm cũ */
    await go('#/'); await pg.fill('#q', K); await w(700);
    ok(!(await pg.locator(`[data-pid="hb${T}"]`).count()) && await pg.locator(`[data-pid="ha${T}"]`).count() > 0, `${W}: POS: hàng Không bán ở POS không hiện ở lưới / tìm`);
    await pg.fill('#q', ''); await kb.press('Escape'); await w(200);
    await kb.press('F4'); await w(); await kb.type('Anh Sáu ' + T); await w(); await pg.locator('[data-testid=cust-list] button').first().click(); await w();
    await pg.fill('#q', 'HA' + T); await kb.press('Enter'); await w(600);
    await (async () => { if (await pg.locator('#b-conv').count()) return pg.click('#b-conv'); await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); })(); await w(400);
    await pg.click('#qe-k-order'); await w(200); await pg.click('#qe-free-add'); await w(200);
    await pg.fill('#fr-n-0', K + ' bản'); await w(300);
    ok(/lần trước 35\.000đ/.test(await txt('#fr-s-0')), `${W}: hàng tự do: gõ trùng hàng tạm cũ → gợi ý kèm giá lần trước`);
    await kb.press('Enter'); await w(300);
    ok(/dùng lại TMP/.test(await txt('[data-testid=fr-tmp]')) && await pg.inputValue('#fr-p-0') !== '', `${W}: Enter → dùng lại mã TMP, điền giá lần trước`);
    await pg.click('#qe-s-none').catch(() => {}); await pg.click('#qe-save'); await w(1800); await esc();
    const d2 = (await call('GET', 'docs')).filter((x) => x.kind === 'order' && x.cid === 'c6' + T).pop();
    ok(d2?.lines.some((l) => l.pid === t2), `${W}: lưu đơn: dòng hàng tự do dùng lại ${t2}, không đẻ mã mới`);
  } catch (e) { ok(false, `${W} lỗi: ${String(e.message).split('\n').slice(0, 3).join(' | ')}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
