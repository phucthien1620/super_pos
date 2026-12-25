/* Bước 8 · DUYỆT WIREFRAME Mẫu in · Thiết lập chung + Hàng hoá · In tem (2026-10-12; docs/wireframes/_tests/t54.js, t55.js), dữ liệu giả:
   Thông tin cửa hàng (chỉ Chủ sửa, xem trước bill K80, Ctrl+Enter, tối đa 2 dòng cuối) · Máy in (bản giả: chưa cài Agent)
   · In tem TK1–TK7: mỗi loại một tem / gộp, lọc + chip, chọn / SL từng loại, Áp SL, in giá hay không, tên cửa hàng, mở với loại cụ thể, bàn phím */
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
  const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t);
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
  const act = () => pg.evaluate(() => document.activeElement?.id || document.activeElement?.className || '');
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const role = async (r) => { await pg.click('[aria-label="Mở menu chức năng"]'); await w(250); await pg.locator('label', { hasText: 'Vai trò (dữ liệu giả)' }).locator('select').selectOption(r); await kb.press('Escape'); await w(); };
  const go = async (h) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(200); await pg.evaluate((x) => { location.hash = x; }, h); await w(300); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* ---- Mẫu in › Thiết lập chung ---- */
  await go('#/mau-in');
  ok(await pg.locator('nav [data-t=shop]').count() === 1 && await pg.locator('nav [data-t=prn]').count() === 1, 'cột trái: nhóm Thiết lập chung (Thông tin cửa hàng · Máy in) đứng đầu');
  await pg.click('nav [data-t=shop]'); await w();
  await pg.click('#s-name'); await kb.type('Ngũ kim Minh Phát'); await w();
  ok((await txt('[data-testid=shop-pv] .prt-st')).includes('Ngũ kim Minh Phát') && await pg.locator('[data-testid=shop-dirty]').count() === 1 && await act() === 's-name', 'gõ tên: xem trước bill K80 đổi ngay, "Chưa lưu", con trỏ giữ ở ô');
  await pg.fill('#s-foot', 'Đổi trả 7 ngày\nCảm ơn quý khách\ndòng 3 bị bỏ'); await w();
  ok((await pg.locator('[data-testid=shop-pv] .prt-ft').innerText()) === 'Đổi trả 7 ngày\nCảm ơn quý khách', 'dòng cuối tối đa 2 dòng, in xuống dòng ở cuối bill');
  await pg.click('#s-addr'); await kb.press('Control+Enter'); await w(300);
  ok(/Đã lưu thông tin cửa hàng/.test(await toast()) && await pg.locator('[data-testid=shop-dirty]').count() === 0, 'Ctrl+Enter LƯU, hết "Chưa lưu"');
  await pg.click('nav [data-t="Báo giá"]'); await w();
  ok((await txt('[data-testid=previews] .prt-st')).includes('Ngũ kim Minh Phát'), 'mẫu khác dùng thông tin mới (đầu phiếu Báo giá)');
  await pg.click('nav [data-t=shop]'); await pg.fill('#s-name', ' '); await kb.press('Control+Enter'); await w();
  ok(/Nhập tên cửa hàng/.test(await toast()) && await act() === 's-name', 'tên trống: không lưu, con trỏ về ô tên');
  await pg.click('#shop-undo'); await w();
  ok(await pg.inputValue('#s-name') === 'Ngũ kim Minh Phát', 'Bỏ thay đổi: về bản đã lưu');
  ok(await noH(), 'Thông tin cửa hàng không tràn ngang');
  await pg.screenshot({ path: SHOT + `tem8-${W}-shop.png`, fullPage: true });
  await pg.click('nav [data-t=prn]'); await w();
  ok(/Chưa cài Print Agent/.test(await txt('[data-testid=ag-st]')) && await pg.locator('[data-testid=prn-rows] [data-dev]').count() === 3 && await pg.locator('#pt-k80').isDisabled(), 'Máy in (bản giả): báo chưa cài Agent, 3 dòng Bill K80 / Chứng từ / Tem, chưa chọn thì In thử khoá');
  ok(await noH(), 'Máy in không tràn ngang');
  await role('nha'); await go('#/mau-in'); await pg.click('nav [data-t=shop]'); await w();
  ok(await pg.locator('#s-name').isDisabled() && await pg.locator('#shop-save').count() === 0 && await pg.locator('[data-testid=shop-ro]').count() === 1, 'Người nhà: thông tin cửa hàng chỉ xem');
  await role('nv'); await go('#/mau-in');
  ok(await pg.locator('nav [data-t=shop]').count() === 0, 'nhân viên ngoài: không có Thiết lập chung');
  await role('chu');

  /* ---- In tem TK1–TK7 ---- */
  await go('#/hang-hoa?tem=ong,keo&kind=ke'); await pg.waitForSelector('[data-testid=tem-rows]');
  const L = () => pg.evaluate(() => [...document.querySelectorAll('[data-testid=tem-rows] tr[data-key]')].map((r) => ({ key: r.dataset.key, sel: r.querySelector('.tem-c').checked, n: +r.querySelector('.tem-n').value })));
  let ls = await L();
  ok(await act() === 'tem-q', 'TK6: hàng nhiều loại → con trỏ ở ô Lọc');
  ok(ls.length === 23 && ls.every((l) => l.sel) && /^22\/22 loại đã chọn$/.test(await txt('[data-testid=tg-n]')), 'TK1 + TK2: tem kệ mỗi loại một tem, 22 loại Ống + Keo, chọn sẵn hết, dòng tiêu đề "22/22 loại đã chọn"');
  await kb.type('21'); await w();
  ls = await L();
  ok(ls.length > 0 && ls.every((l) => /^ong\|21-/.test(l.key)) && /Đang lọc \d+\/23/.test(await txt('[data-testid=tem-tools]')), 'lọc "21": chỉ Ø21 (không khớp nhầm dày 2.1), "Đang lọc x/23": ' + ls.map((l) => l.key).join(' '));
  await kb.press('Enter'); await w();
  const first = await pg.evaluate(() => document.activeElement.closest('tr')?.dataset.key);
  ok(first === ls[0].key && (await txt('[data-testid=tem-pv-n]')).includes('Ø21'), 'Enter → ô SL dòng đầu, xem trước theo dòng đang trỏ');
  await kb.press('ArrowDown'); await w();
  const second = await pg.evaluate(() => document.activeElement.closest('tr')?.dataset.key);
  ok(second === ls[1].key, '↓ sang dòng kế');
  await kb.press(' '); await w();
  ok((await L()).find((l) => l.key === second).sel === false, 'Space: bỏ chọn dòng');
  await kb.press('Control+a'); await kb.type('4'); await w();
  ok((await L()).find((l) => l.key === second).sel === true && (await L()).find((l) => l.key === second).n === 4, 'gõ SL ở dòng chưa chọn → tự chọn lại');
  await pg.fill('#tem-q', ''); await w();
  await pg.click('[data-chip="day:1.6"]'); await w();
  ls = await L();
  ok(ls.every((l) => /-1\.6$/.test(l.key)), 'chip 1.6: chỉ loại dày 1.6, Keo ẩn');
  await pg.click('#tem-none'); await w();
  ok(/đang bị bộ lọc ẩn, vẫn in/.test(await txt('#tem-tot')) && (await L()).every((l) => !l.sel), 'Bỏ hết chỉ dòng đang hiện; chân hộp báo dòng đã chọn bị lọc ẩn vẫn in');
  await pg.fill('#tem-set', '3'); await pg.click('#tem-apply'); await w();
  ok((await L()).every((l) => l.sel && l.n === 3), 'Áp SL 3 cho dòng đang hiện');
  await pg.click('[data-chip="day:1.6"]'); await w();
  const tot = (await L()).filter((l) => l.sel).reduce((a, l) => a + l.n, 0);
  ok((await txt('#tem-go')) === `IN ${tot} TEM · Ctrl+Enter`, 'nút IN đúng tổng tem đã chọn: ' + tot);
  await pg.screenshot({ path: SHOT + `tem8-${W}-each.png`, fullPage: true });
  ok(await noH(), 'hộp In tem không tràn ngang');
  /* TK3 */
  ok(await pg.locator('[data-testid=tem-prev] .tm-pr').count() === 1, 'tem kệ có giá: giá to');
  await pg.uncheck('#tm-o-price'); await w();
  ok(await pg.locator('[data-testid=tem-prev] .tm-pr').count() === 0 && await pg.locator('#tm-o-u2').isDisabled() && await pg.locator('[data-testid=tm-kem-off]').count() === 1, 'TK3 tắt Giá lẻ: tem không giá, Giá đơn vị phụ khoá, không chọn Gộp');
  await pg.check('#tm-o-price'); await pg.getByRole('radio', { name: 'Gộp 1 tem bảng giá' }).click(); await w();
  ok((await L()).filter((l) => l.key.startsWith('ong|')).length === 1 && /bảng giá 22 loại/.test(await txt('[data-testid=tem-rows]')), 'Gộp: Ống còn 1 dòng bảng giá');
  ok(!/Thợ|Vốn/.test(await txt('[data-testid=tem-prev]')), 'tem kệ không in giá nhóm / vốn');
  await pg.getByRole('radio', { name: 'Mỗi loại một tem' }).click(); await w();
  /* TK4 */
  ok(!(await pg.isChecked('#tm-o-store')) && await pg.locator('[data-testid=tem-prev] .tm-st').count() === 0, 'TK4: tên cửa hàng mặc định tắt');
  await pg.check('#tm-o-store'); await w();
  ok((await txt('[data-testid=tem-prev] .tm-st')) === 'Ngũ kim Minh Phát', 'bật: tên cửa hàng dòng nhỏ trên cùng tem kệ');
  await pg.getByRole('radio', { name: 'Tem SP (dán hàng)' }).click(); await w();
  ok(!(await pg.isChecked('#tm-o-store')), 'Tem SP nhớ riêng (vẫn tắt)');
  await pg.check('#tm-o-store'); await w();
  ok((await txt('[data-testid=tem-prev] .tm-st')) === 'Ngũ kim Minh Phát', 'Tem SP có tên cửa hàng');
  await pg.click('#tem-go'); await w(300);
  ok(/Đã gửi \d+ tem SP 72×22/.test(await toast()) && await pg.evaluate(() => { const o = JSON.parse(localStorage.getItem('spos.hh.tem.v1')); return o.sp.store === 1 && o.ke.store === 1 && o.keMode === 'each'; }), 'In: gửi lệnh, nhớ lựa chọn trên máy');
  /* TK2 mở với loại cụ thể */
  await go('#/hang-hoa?tem=' + encodeURIComponent('ong:21-1.6*5') + '&kind=ke'); await pg.waitForSelector('[data-testid=tem-rows]');
  ls = await L();
  ok(ls.length === 22 && ls.filter((l) => l.sel).map((l) => l.key + '=' + l.n).join() === 'ong|21-1.6=5', 'TK2: mở với Ø21/1.6 → liệt kê 22 loại, chỉ chọn sẵn loại đó (SL 5)');
  await kb.press('Escape'); await w();
  await go('#/hang-hoa?tem=keo*2&kind=ke'); await pg.waitForSelector('[data-testid=tem-rows]');
  ok(await pg.locator('#tem-q').count() === 0 && /tem-n/.test(await act()), 'hàng một loại: không ô lọc, con trỏ vào ô SL');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
