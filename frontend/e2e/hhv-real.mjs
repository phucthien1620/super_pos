/* HHV-1 trên MÁY CHỦ THẬT ("đồng ý HHV-1" 2026-11-25, wireframe hhv-1.html) · 1280 / 390 / 320. Hàng riêng 6 loại (Ø × dày), đơn vị bó = 10 cây:
   khung 2 "Loại & giá" · thuộc tính thu 1 dòng (Sửa thuộc tính mở khai) · Chung hiện thẳng · bộ cột Giá / Kho / Nhận diện / Tất cả: cột Loại luôn ≥ 140px thấy tên ·
   ngăn chi tiết loại không tràn, Alt+↓ đổi loại, Esc đóng về đúng nút · ↺ về chung · Công cụ ▾ → Điền hàng loạt · khung 6 có Rã ·
   điện thoại: thẻ loại → màn chi tiết toàn màn, › sang loại sau, XONG về · sửa giá lẻ ở bảng rồi Lưu → máy chủ ghi · không tràn ngang. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const T = Date.now() % 100000, ID = 'hv' + T, NAME = `Ống HHV ${T}`;
const { call } = await asUser('Chủ');
const KS = ['21-1.6', '21-2.0', '27-1.6', '27-2.0', '34-1.6', '34-2.0'];
await call('POST', 'catalog/products', { id: ID, code: 'HV' + T, name: NAME, alias: '', spec: '', brand: '', cat: 'dn-van', base: 0, floor: 0, gp: {}, warranty: 'Không',
  units: [{ n: 'cây', f: 1 }, { n: 'bó', f: 10, mul: true }], saleUnit: 'cây', buyUnit: 'cây', shelf: 'A1',
  variants: { attrs: [{ key: 'phi', label: 'Ø', values: ['21', '27', '34'] }, { key: 'day', label: 'Dày', values: ['1.6', '2.0'] }], price: Object.fromEntries(KS.map((k, i) => [k, 20000 + i * 1000])), ov: { '27-1.6': { shelf: 'A3' } } } });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 768, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const esc = async () => { for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const vis = (s) => pg.locator(s).first().isVisible();
  let st = 'đăng nhập';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200); await esc();
    st = 'mở hồ sơ';
    await pg.evaluate((id) => { location.hash = '#/hang-hoa?ed=' + id; }, ID); await pg.waitForSelector('[data-card="2"]'); await w(600);
    if (!(await pg.locator('[data-testid=v-list]').count())) { await pg.getByTestId('card-2').click(); await w(400); }
    ok(/Loại & giá/.test(await pg.getByTestId('card-2').innerText()) && await vis('[data-card="2"] [data-testid=v-list]'), `${W}: V1 khung 2 = Loại & giá, chứa bảng loại`);
    const ksum = (await pg.getByTestId('k-sum').innerText()).replace(/\s+/g, ' '), nkh = await pg.locator('[data-testid=khai]').count();
    ok(/21 · Ø?27 · Ø?34 — .*1.6 · 2.0 → 6 loại/.test(ksum) && !nkh, `${W}: V2 thuộc tính thu 1 dòng "${ksum}"${nkh ? ' (khai đang mở)' : ''}`);
    await pg.click('#v-khai'); await w(300);
    ok(await vis('[data-testid=khai]'), `${W}: V2 Sửa thuộc tính mở khai loại`);
    await pg.click('#v-khai'); await w(200);
    ok(await pg.locator('[data-testid=chung]').count() === 1 && !(await pg.locator('#b-chung').count()), `${W}: V3 phần Chung hiện thẳng (không còn hộp Sửa)`);
    ok(!(await pg.locator('#ch-alias, #ch-spec, #ch-shelf, #ch-img').count()), `${W}: V7 bỏ ô tick "chung" ở khung Mã / ảnh`);
    if (!ph) {
      st = 'bộ cột';
      for (const t of ['g', 'k', 'n', 'all']) {
        await pg.click('#vt-' + t); await w(250);
        const r = await pg.evaluate(() => { const td = document.querySelector('[data-testid=v-t] tbody tr[data-k] td'), b = td?.querySelector('b'); return { w: td?.getBoundingClientRect().width ?? 0, t: b?.textContent ?? '', bw: b?.getBoundingClientRect().width ?? 0 }; });
        ok(r.w >= 140 && /21/.test(r.t) && r.bw > 30, `${W}: V4 thẻ ${t}: cột Loại ${Math.round(r.w)}px, tên "${r.t}" thấy được`);
      }
      const sx = await pg.evaluate(() => { const b = document.querySelector('[data-testid=v-sx]'), c = b.closest('section').getBoundingClientRect(), r = b.getBoundingClientRect(); return { in: r.right <= c.right + 1, scr: b.scrollWidth > b.clientWidth }; });
      ok(sx.in, `${W}: V4 thẻ Tất cả: bảng nằm trong khung (cuộn ngang trong bảng: ${sx.scr ? 'có' : 'không cần'})`);
      await pg.click('#vt-k'); await w(250);
      const i27 = KS.indexOf('27-1.6'), sh = pg.locator('#c-shelf-' + i27);
      ok(await sh.inputValue() === 'A3' && /ov/.test(await sh.getAttribute('class')), `${W}: V7 thẻ Kho: kệ riêng Ø27·1.6 đậm ●`);
      await pg.getByRole('button', { name: /Trả Kệ .* về chung/ }).first().click(); await w(250);
      ok(await sh.inputValue() === '' && await sh.getAttribute('placeholder') === 'A1', `${W}: V7 ↺ về chung (ô mờ hiện A1)`);
      st = 'ngăn chi tiết';
      await pg.click('#vt-g'); await w(200);
      await pg.click('#ex-0'); await w(400);
      const d = await pg.evaluate(() => { const a = document.querySelector('[data-testid=v-dw]'), c = a.closest('section').getBoundingClientRect(), r = a.getBoundingClientRect(), sd = document.querySelector('[data-testid=v-side]')?.getBoundingClientRect(); return { in: r.right <= c.right + 1 && r.left >= c.left, w: r.width, side: sd?.width ?? 0, x: a.scrollWidth <= a.clientWidth + 1 }; });
      ok(d.in && d.w >= 600 && d.side >= 200 && d.x, `${W}: HHV-1b chi tiết rộng ${Math.round(d.w)}px (≥ 600), danh sách loại trái ${Math.round(d.side)}px, không cuộn ngang`);
      if (process.env.SHOT) await pg.locator('[data-testid=v-dw]').screenshot({ path: `${process.env.SHOT}/hhv-dw-${W}.png` }).catch(() => {}), await pg.locator('[data-card="2"]').screenshot({ path: `${process.env.SHOT}/hhv-c2-${W}.png` }).catch(() => {});
      await pg.click('#vl-2'); await w(300);
      ok(/27/.test(await pg.getByTestId('dw-n').innerText()), `${W}: HHV-1b bấm loại ở danh sách trái → đổi chi tiết`);
      await pg.click('#vl-0'); await w(300);
      const rows = await pg.locator('[data-testid=v-dw] [data-row]').evaluateAll((a) => a.map((e) => e.dataset.row).join(','));
      ok(/21.*1.6/.test(await pg.getByTestId('dw-n').innerText()) && /Bảng giá.*Kho.*Nhận diện.*Mã/.test(rows), `${W}: V6 ngăn có ${rows}`);
      await kb.press('Alt+ArrowDown'); await w(300);
      ok(/21.*2.0|2,0/.test(await pg.getByTestId('dw-n').innerText()), `${W}: V6 Alt+↓ sang loại sau: ${await pg.getByTestId('dw-n').innerText()}`);
      await kb.press('Escape'); await w(300);
      ok(!(await pg.locator('[data-testid=v-dw]').count()) && await pg.evaluate(() => document.activeElement?.id === 'ex-1') && await pg.locator('[data-testid=ed]').count() === 1, `${W}: V6 Esc đóng ngăn, con trỏ về nút của loại (không rời hồ sơ)`);
      st = 'công cụ';
      await pg.getByTestId('v-tools').click(); await w(200); await pg.getByTestId('v-t-fill').click(); await w(300);
      ok(await vis('#fill-v') && await pg.evaluate(() => document.activeElement?.id === 'fill-v'), `${W}: V5 Công cụ ▾ → Điền hàng loạt (con trỏ vào ô giá trị)`);
      await kb.press('Escape'); await w(200);
      st = 'lưu';
      await pg.fill('#vp-0', '25.500'); await w(200);
    } else {
      st = 'điện thoại';
      ok(await vis('#cx-0') && !(await vis('[data-testid=v-t]')), `${W}: V8 thẻ loại (không bảng)`);
      const h = await pg.locator('#cx-0').evaluate((e) => e.getBoundingClientRect().height);
      ok(h >= 44, `${W}: V8 thẻ loại cao ${Math.round(h)}px ≥ 44`);
      await pg.click('#cx-0'); await w(400);
      const r = await pg.getByTestId('v-dw').evaluate((e) => { const b = e.getBoundingClientRect(); return getComputedStyle(e).position === 'fixed' && b.width >= innerWidth - 1 && e.scrollWidth <= e.clientWidth + 1; });
      ok(r, `${W}: V8 chi tiết loại toàn màn, không tràn ngang`);
      const n0 = await pg.getByTestId('dw-n').innerText(); await pg.click('#dw-next'); await w(300);
      ok(n0 !== await pg.getByTestId('dw-n').innerText(), `${W}: V8 › sang loại sau`);
      await pg.click('#dw-ok'); await w(300);
      ok(!(await pg.locator('[data-testid=v-dw]').count()) && await vis('#cx-0'), `${W}: V8 XONG về danh sách loại`);
      await pg.getByTestId('card-6').click(); await w(300);
    }
    if (!ph) { await kb.press('Alt+6'); await w(300); }
    ok(await vis('#e-unvar'), `${W}: V1 khung 6 Bán lẻ · đi kèm có Rã thành hàng thường`);
    ok(await noX(), `${W}: không tràn ngang`);
    if (!ph) {
      await kb.press('Control+Enter'); await w(2500);
      const p = (await call('GET', 'catalog/products?ids=' + ID))[0];
      ok(p.variants.price['21-1.6'] === 25500 && p.variants.ov?.['27-1.6']?.shelf == null, `${W}: Lưu → máy chủ ghi giá Ø21·1.6 = 25.500, kệ Ø27·1.6 về chung`);
    }
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hhv-err-${W}.png` }).catch(() => {}); }
  if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/hhv-${W}.png`, fullPage: false }).catch(() => {});
  await ctx.close();
}
await call('PUT', 'catalog/products/' + ID, { ...(await call('GET', 'catalog/products?ids=' + ID))[0], st: 'luu' }).catch(() => {});
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'hhv-real: ALL PASS');
process.exit(fail ? 1 : 0);
