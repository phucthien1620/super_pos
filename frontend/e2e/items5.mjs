/* Bước 5 Hàng hoá (DUYỆT WIREFRAME Hàng hoá 2026-10-11, docs/wireframes/hang-hoa.html · _tests/t48.js): phần code ngay
   U2 "n loại · m sắp hết" · VAR-09 tối thiểu từng loại (quy ước B: trống = mức chung, 0 = không theo dõi) · H3 thanh chọn 4 nút + Sửa khác ▾ (Tồn tối thiểu…)
   · P23 mã chữ vốn / lãi (Alt+V) · H5 bảng cây Nhóm hàng · H6 bảng Thuộc tính mở tại chỗ + "Dùng ở" → Sản phẩm đã lọc */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
import { mkdirSync } from 'fs';
import { tmpdir } from 'os';

const URL = process.env.POS_URL || 'http://localhost:4173/';
const SHOT = tmpdir() + '/spos-shots/';
mkdirSync(SHOT, { recursive: true });
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  console.log('--', W);
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 120) => pg.waitForTimeout(t);
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const txt = (s) => pg.locator(s).first().textContent();
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  await pg.click('[aria-label="Mở menu chức năng"]'); await w(250);
  await pg.getByRole('button', { name: 'Hàng hoá', exact: true }).click(); await pg.waitForSelector('#sp-t');

  /* ---- U2 + VAR-09 ---- */
  const vs = await txt('#sp-t tr[data-id="ong"] [data-testid=vsum]');
  ok(/^22 loại · 5 sắp hết$/.test(vs.trim()), 'U2: ô Tồn hàng nhiều loại = "22 loại · 5 sắp hết" (không cộng gộp): ' + vs);
  await pg.click('#sp-t tr[data-id="ong"] [data-testid=vsum]'); await w();
  ok(await pg.locator('#sp-t tr.vc[data-id="ong"]').count() === 22, 'bấm tóm tắt: xổ 22 dòng loại');
  const m9 = pg.locator('#sp-t tr.vc[data-vid="9-1.6"] input[data-f=min]');
  ok(await m9.getAttribute('placeholder') === 'chung 10' && await m9.inputValue() === '', 'VAR-09: loại để trống ghi mờ "chung 10"');
  ok(await pg.inputValue('#sp-t tr.vc[data-vid="21-1.6"] input[data-f=min]') === '50', 'loại đặt riêng hiện mức riêng (Ø21/1.6 = 50)');
  ok(await pg.locator('#sp-t tr.vc[data-vid="11-1.8"] [data-testid=low]').count() === 1, 'loại dưới mức chung có dấu ↓ (Ø11/1.8 tồn 3 < 10)');
  await pg.fill('#sp-t tr.vc[data-vid="42-1.6"] input[data-f=min]', '60'); await w(); await pg.fill('#sp-t tr.vc[data-vid="11-1.8"] input[data-f=min]', '0'); await w();
  await kb.press('Control+Enter'); await w(200);
  ok(/^22 loại · 5 sắp hết$/.test((await txt('#sp-t tr[data-id="ong"] [data-testid=vsum]')).trim()) && await pg.inputValue('#sp-t tr.vc[data-vid="11-1.8"] input[data-f=min]') === '0',
    'đặt Ø42/1.6 = 60 (sắp hết) + Ø11/1.8 = 0 (không theo dõi) → vẫn 5 sắp hết; ô 0 hiện "0"');
  await pg.fill('#sp-t tr.vc[data-vid="11-1.8"] input[data-f=min]', ''); await w(); await kb.press('Control+Enter'); await w(200);
  ok(/6 sắp hết/.test(await txt('#sp-t tr[data-id="ong"] [data-testid=vsum]')) && await pg.getAttribute('#sp-t tr.vc[data-vid="11-1.8"] input[data-f=min]', 'placeholder') === 'chung 10', 'xoá ô = về mức chung → 6 sắp hết');
  await pg.click('#sp-t tr[data-id="ong"] [data-testid=vsum]'); await w();
  await pg.getByTestId('tk-low').click(); await w();
  ok(await pg.locator('#sp-t tr[data-id="ong"]').count() === 1, 'lọc "Sắp hết" có hàng nhiều loại có loại sắp hết');
  await pg.click('[data-testid=sp-st] >> text=Đang bán'); await w();

  /* ---- P23 mã chữ ---- */
  const v0 = (await txt('#sp-t tr[data-id="keo"] td[data-l="Vốn"]')).trim(), l0 = (await txt('#sp-t tr[data-id="keo"] td[data-l="Lãi %"]')).trim();
  ok(/^[A-Z.]+\s*BQ(\s*—|\s*\d|$)/.test(v0) && /^[A-Z]+%$/.test(l0), `P23: vốn, lãi % hiện mã chữ (${v0} · ${l0})`);
  await kb.press('Alt+v'); await w();
  ok(/^\d{1,3}(\.\d{3})*\s*BQ(\s*—|\s*\d|$)/.test((await txt('#sp-t tr[data-id="keo"] td[data-l="Vốn"]')).trim()) && /SỐ/.test(await txt('#b-cc')), 'Alt+V: hiện số, nút ghi "Vốn: SỐ"');
  await pg.click('#b-cc'); await w();
  ok(/^[A-Z.]+\s*BQ(\s*—|\s*\d|$)/.test((await txt('#sp-t tr[data-id="keo"] td[data-l="Vốn"]')).trim()), 'bấm nút Vốn: về mã chữ');

  /* ---- H3 thanh chọn + Tồn tối thiểu… ---- */
  await pg.check('#sp-t tr[data-id="keo"] input[type=checkbox]'); await pg.check('#sp-t tr[data-id="bang"] input[type=checkbox]'); await w();
  ok(await pg.locator('#sel-price, #sel-gp, #sel-mv, #sel-more').count() === 4 && !(await pg.locator('#sel-war').count()), 'H3: 3 nút hay dùng + Sửa khác ▾ (Đặt bảo hành vào trong)');
  await pg.click('#sel-more'); await w();
  ok(/Đặt bảo hành.*Đổi cách tính vốn.*Tồn tối thiểu.*Ngừng bán.*Lưu trữ/.test(await txt('[data-testid=pop-selm]')), 'Sửa khác ▾: Đặt bảo hành · Đổi cách tính vốn · Tồn tối thiểu · Ngừng bán · Lưu trữ');
  await pg.click('#sel-min'); await w(); await pg.fill('#mn-v', '150'); await kb.press('Enter'); await w(200);
  ok(await pg.inputValue('#c_keo_p_min') === '150' && await pg.inputValue('#c_bang_p_min') === '150' && /Đã đặt tối thiểu 150 cho 2 hàng/.test(await toast()), 'Tồn tối thiểu hàng loạt: 2 hàng = 150');
  await pg.getByRole('button', { name: 'Hoàn tác' }).click(); await w();
  ok(await pg.inputValue('#c_keo_p_min') === '40', 'Hoàn tác: về mức cũ');
  await pg.click('[data-testid=selbar] >> text=Bỏ chọn'); await w();

  /* ---- hồ sơ v3: tối thiểu chung (dòng Chung) + mức riêng từng loại (cột Tồn tối thiểu) + ô vốn gõ mã chữ ---- */
  const tab2 = async () => { if (W < 760) { await pg.click('#tab-loai'); await w(); } };
  await pg.dblclick('#sp-t tr[data-id="ong"] td[data-l="Giá lẻ"]'); await pg.waitForSelector('[data-testid=ed]'); await tab2();
  ok(/tối thiểu 10/.test(await txt('#chung-t')), 'dòng Chung: tối thiểu 10 (mức chung)');
  const MR = (k) => (W < 760 ? null : `[data-testid=v-t] tr[data-k="${k}"] [data-col=min]`);
  if (W > 760) {
    ok(await pg.inputValue(MR('21-1.6')) === '50' && await pg.getAttribute(MR('9-1.6'), 'placeholder') === '10', 'cột Tồn tối thiểu: Ø21/1.6 riêng 50 · Ø9/1.6 mờ "10" (theo chung)');
    await pg.fill(MR('90-1.6'), '250'); await kb.press('Control+Enter'); await w(250);
  } else {
    const i = await pg.evaluate(() => [...document.querySelectorAll('[data-testid=v-cards] [data-k]')].findIndex((x) => x.dataset.k === '90-1.6'));
    await pg.click('#cx-' + i); await w(); await pg.fill(`#m${i}-min`, '250'); await kb.press('Control+Enter'); await w(250);
  }
  ok(/7 sắp hết/.test(await txt('#sp-t tr[data-id="ong"] [data-testid=vsum]')), 'lưu hồ sơ: Ø90/1.6 = 250 (tồn 200) → 7 sắp hết');
  await pg.locator('#sp-t tr[data-id="son"]').hover(); await pg.click('[aria-label="Mở hồ sơ Sơn chống thấm"]'); await pg.waitForSelector('[data-testid=ed]'); await tab2();
  const ec = await pg.inputValue('#e-cost');
  await pg.click('#e-cost'); await kb.press('Control+a'); await kb.type('UCS'); await w();
  ok(/^[A-Z.]+$/.test(ec) && /UCS/.test(await pg.inputValue('#e-cost')), `ô vốn cố định hiện mã chữ (${ec}), gõ được chữ`);
  await pg.click('#e-min'); await w();
  ok((await pg.inputValue('#e-cost')) === 'UCS', 'rời ô: giữ mã chữ UCS');
  await kb.press('Alt+v'); await w(); ok((await pg.inputValue('#e-cost')) === '157.000', 'Alt+V: ô vốn hiện số 157.000 (gõ UCS = 157 nghìn)'); await kb.press('Alt+v'); await w();
  await kb.press('Escape'); await w(); await kb.press('Escape'); await w(200);

  /* ---- H5 Nhóm hàng ---- */
  await kb.press('Alt+4'); await w();
  ok(await pg.locator('[data-testid=cat-t]').isVisible() && !(await pg.locator('.sp2').count()), 'H5: Nhóm hàng là bảng cây toàn rộng (không chia đôi)');
  ok(await pg.locator('tr[data-cat="son"] select[aria-label^="Cách tính vốn"].own').count() === 1 && await pg.locator('tr[data-cat="dn-ong"] select[aria-label^="Cách tính vốn"].inh0').count() === 1, 'đặt riêng chữ đậm (Sơn: Cố định), kế thừa chữ xám');
  const n0 = await pg.locator('[data-testid=cat-t] tbody tr').count();
  await pg.click('tr[data-cat="dn"] [data-testid=c-tog]'); await w();
  ok(await pg.locator('[data-testid=cat-t] tbody tr').count() < n0 && !(await pg.locator('tr[data-cat="dn-ong"]').count()), '▾ thu nhánh Điện nước');
  await kb.press('ArrowRight'); await w(); ok(await pg.locator('tr[data-cat="dn-ong"]').count() === 1, '→ ở nút ▸: mở lại nhánh');
  const bh = pg.locator('tr[data-cat="dn-ong"] input[aria-label^="Bảo hành"]');
  await bh.fill('6'); await kb.press('Enter'); await w();
  ok(/áp cho \d+ hàng/.test(await toast()) && await bh.evaluate((e) => e.classList.contains('own')), 'sửa bảo hành tại ô: Ống nhựa 6 tháng (chữ đậm)');
  await pg.click('tr[data-cat="son"] [data-testid=c-sm]'); await w();
  ok(await pg.locator('[data-testid=c-sub]').count() === 1, 'Lượng nhỏ: mở bảng mốc ngay dưới dòng');
  await pg.click('tr[data-cat="dn-ong"] [data-testid=c-n]'); await w();
  ok(await pg.locator('#sp-t').isVisible() && await pg.locator('#sp-t tbody tr[data-id]:not(.vc)').count() >= 4 && !(await pg.locator('#sp-t tr[data-id="keo"]').count()), 'bấm "n hàng →": Sản phẩm lọc theo nhóm Ống nhựa');

  /* ---- H6 Thuộc tính ---- */
  await kb.press('Alt+2'); await w();
  ok(await pg.locator('[data-testid=tt-t]').isVisible() && !(await pg.locator('[data-testid=tt-sub]').count()), 'H6: Thuộc tính là bảng, chưa mở dòng');
  await pg.click('[data-testid=tt-t] tr[data-tt="phi"] td:nth-child(2)'); await w();
  ok(await pg.locator('[data-testid=tt-sub] [data-testid=a-vals]').count() === 1, 'bấm dòng: bảng giá trị mở ngay dưới');
  await pg.click('#ttt-pre'); await w(); ok(await pg.locator('[data-testid=tt-sub] [data-testid=a-pre]').count() === 1, 'tab nhỏ Bộ mẫu');
  await pg.click('#ttt-val'); await w();
  await pg.click('[data-testid=a-vals] tr[data-v="21"] [data-testid=val-use]'); await w();
  ok(await pg.locator('#sp-t').isVisible() && /Đường kính.*21/.test(await txt('[data-testid=f-av]')) && await pg.locator('#sp-t tbody tr[data-id]:not(.vc)').count() >= 4 && !(await pg.locator('#sp-t tbody tr[data-id=keo]').count()), '"Dùng ở" → Sản phẩm lọc Ø21 (chỉ hàng có Ø21, chip lọc)');
  await pg.click('[aria-label="Bỏ lọc thuộc tính"]'); await w();
  ok(!(await pg.locator('[data-testid=f-av]').count()) && await pg.locator('#sp-t tbody tr[data-id]').count() > 10, '✕ bỏ lọc thuộc tính');
  await kb.press('Alt+2'); await w(); await pg.click('#q'); await kb.press('ArrowDown'); await w();
  ok(await pg.locator('[data-testid=tt-sub]').count() === 1, '↑↓ ở ô tìm mở dòng');

  for (const t of ['1', '2', '4']) { await kb.press('Alt+' + t); await w(); ok(await noH(), `tab Alt+${t}: không cuộn ngang`); }
  await pg.screenshot({ path: SHOT + `items5-${W}.png` });
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
