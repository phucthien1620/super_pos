/* LCH-1 trên MÁY CHỦ THẬT ("đồng ý" 2026-11-24, wireframe lch-1.html) · 1280 / 390 / 320. Hàng riêng 6 loại (Ø21…Ø90), Ø27 có thông số riêng:
   hộp chọn + hộp thông tin "Ø27 · dày 1,8 mm" / loại khác thông số chung · chip loại hay bán (máy chủ sales/hotv, bù loại còn tồn) trên ô ·
   bấm chip = +1 vào giỏ · chip hết hàng viền đứt → mở hộp chọn · "… 6" mở hộp chọn · Enter trên chip · Hiển thị › số chip (2 / Tắt) ·
   điện thoại tối đa 2 chip + "…" · không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const T = Date.now() % 100000, ID = 'lc' + T, NAME = `Ống LCH ${T}`, SP = 'ống nước lạnh LCH', S27 = 'dày 1,8 mm';
const { call } = await asUser('Chủ');
const KS = ['21', '27', '34', '42', '60', '90'];
await call('POST', 'catalog/products', { id: ID, code: 'LC' + T, name: NAME, alias: '', spec: SP, brand: '', cat: 'dn-van', base: 0, floor: 0, gp: {}, warranty: 'Không',
  units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây', variants: { attrs: [{ key: 'phi', label: 'Ø', values: KS }], price: Object.fromEntries(KS.map((k, i) => [k, 10000 + i * 1000])), ov: { 27: { spec: S27 } } } });
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: ['21', '27', '34', '42'].map((k) => ({ pid: ID, vid: k, v: 20 })) });
let seq = 0;
const sell = (k) => call('POST', 'sales/invoices', { uid: `lch-${T}-${++seq}`, cid: 'walk', group: 'Lẻ', lines: [{ pid: ID, vid: k, unit: 'cây', qty: 1, total: 10000 + KS.indexOf(k) * 1000 }], need: 10000 + KS.indexOf(k) * 1000, pay: { cash: 10000 + KS.indexOf(k) * 1000 }, discount: { type: 'vnd', val: 0 } });
await sell('42'); await sell('42'); await sell('34');
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: ID, vid: '42', v: 0 }] }); /* loại hay bán nhất hết hàng → chip viền đứt */
const hv = (await call('GET', 'sales/hotv'))[ID] ?? [], inSt = ['21', '27', '34'];
const exp = [...hv.filter((k) => KS.includes(k)).slice(0, 4)]; for (const k of inSt) if (exp.length < 4 && !exp.includes(k)) exp.push(k);
const vl = (k) => 'Ø' + k;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const over = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('[data-testid=t-chips] button')].some((e) => { const r = e.getBoundingClientRect(), t = e.closest('[data-pid]').getBoundingClientRect(); return r.width && r.right > t.right + 1; }));
  const esc = async () => { for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  const tile = pg.locator(`[data-pid="${ID}"]`).first(), chip = tile.getByTestId('t-chips');
  const vis = async () => { const r = []; for (const b of await chip.locator('button[data-ck]').all()) if (await b.isVisible()) r.push(await b.getAttribute('data-ck')); return r; };
  let st = '';
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(1000); await esc();
    if (await pg.getByRole('button', { name: 'LẬP MỚI' }).count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await w(300); await esc(); }
    await pg.fill('#q', NAME); await w(800);
    st = 'chip';
    const v = await vis();
    ok(ph ? JSON.stringify(v) === JSON.stringify(exp.slice(0, 2)) : JSON.stringify(v) === JSON.stringify(exp), `${W}: chip theo loại hay bán + bù loại còn tồn: ${v.map(vl).join(' ')} (mong ${exp.slice(0, ph ? 2 : 4).map(vl).join(' ')})`);
    ok(await tile.getByTestId('t-chm').isVisible() && (await tile.getByTestId('t-chm').innerText()).includes('6'), `${W}: chip "… 6" (còn loại khác)`);
    ok(!(await over()), `${W}: chip không tràn ô / trang`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/lch-${W}.png` }).catch(() => {});
    const inK = v.find((k) => inSt.includes(k)), outK = v.find((k) => !inSt.includes(k));
    await chip.locator(`[data-ck="${inK}"]`).click(); await w(500);
    ok(await tile.getByRole('button', { name: 'Sửa số lượng trong giỏ' }).count() === 1 && !(await pg.locator('[data-modal]').count()), `${W}: bấm chip ${vl(inK)} → vào giỏ ngay`);
    if (outK) {
      ok(/border-dashed/.test(await chip.locator(`[data-ck="${outK}"]`).getAttribute('class')), `${W}: chip ${vl(outK)} hết hàng viền đứt`);
      await chip.locator(`[data-ck="${outK}"]`).click(); await w(600);
      ok(await pg.locator('[data-modal]').count() > 0, `${W}: bấm chip hết hàng → mở hộp chọn loại`); await esc();
    }
    st = 'hộp chọn';
    await tile.getByTestId('t-chm').click(); await w(700);
    const sp = (await pg.locator('[data-testid=v-spec]').allInnerTexts()).map((x) => x.replace(/ /g, ' ').trim());
    ok(sp.includes('· ' + S27) && sp.filter((x) => x === '· ' + SP).length >= 4, `${W}: hộp chọn: "Ø27 · ${S27}", loại khác "· ${SP}"`);
    ok(!(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `${W}: hộp chọn không tràn`);
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/lch-vm-${W}.png` }).catch(() => {});
    await esc();
    if (!ph) {
      st = 'phím';
      await chip.locator(`[data-ck="${inK}"]`).focus(); await kb.press('Enter'); await w(500);
      ok(!(await pg.locator('[data-modal]').count()), `${W}: Enter trên chip → thêm giỏ (không mở hộp)`);
      st = 'hộp thông tin';
      await tile.click({ button: 'right', position: { x: 10, y: 10 } }); await pg.getByRole('menuitem', { name: /Thông tin/ }).click(); await w(700);
      ok((await pg.locator('[data-testid=if-vspec]').allInnerTexts()).some((x) => x.includes(S27)), `${W}: hộp thông tin: danh sách loại "Ø27 · ${S27}"`);
      await esc();
      st = 'Hiển thị';
      await pg.getByTestId('dsp').click(); await w(200); await pg.selectOption('#dsp-ch', '2'); await kb.press('Escape'); await w(300);
      ok((await vis()).length === 2, `${W}: Hiển thị › 2 chip`);
      await pg.getByTestId('dsp').click(); await w(200); await pg.selectOption('#dsp-ch', '0'); await kb.press('Escape'); await w(300);
      ok(await tile.getByTestId('t-chips').count() === 0, `${W}: Hiển thị › Tắt → ô như cũ`);
      await pg.reload(); await pg.waitForSelector('[data-pid]'); await w(800); await esc(); await pg.fill('#q', NAME); await w(800);
      ok(await tile.getByTestId('t-chips').count() === 0, `${W}: máy nhớ "Tắt" sau tải lại`);
      await pg.getByTestId('dsp').click(); await w(200); await pg.selectOption('#dsp-ch', '4'); await kb.press('Escape'); await w(300);
    }
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/lch-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
console.log(fail ? `lch-real: ${fail} FAIL` : 'lch-real: ALL PASS'); process.exit(fail ? 1 : 0);
