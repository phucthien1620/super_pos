/* Bước 5 bổ sung (DUYỆT WIREFRAME Hàng hoá lần 2, 2026-10-11 · docs/wireframes/hang-hoa.html · _tests/t49.js):
   bảng giá đơn vị × nhóm có ô "—" (gõ -) = chưa có giá · mục 4 · Kho sửa tồn ngay trong hồ sơ (gõ theo đơn vị;
   hàng đã có → phiếu điều chỉnh có lý do, hàng mới → tồn đầu) · lưới loại chế độ [Tồn] */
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
  const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ').trim();
  const val = (s) => pg.inputValue(s);
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const type = async (s, v) => { await pg.click(s); await kb.press('Control+a'); await kb.type(v, { delay: 10 }); await w(80); };
  const NM = { oc: 'Ốc vít inox M6', ong: 'Ống PVC Bình Minh' };
  const open = async (id) => { await pg.locator(`#sp-t tr[data-id="${id}"]`).hover(); await pg.click(`[aria-label="Mở hồ sơ ${NM[id]}"]`); await pg.waitForSelector('[data-testid=ed]'); await w(200); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  await pg.click('[aria-label="Mở menu chức năng"]'); await w(250);
  await pg.getByRole('button', { name: 'Hàng hoá', exact: true }).click(); await pg.waitForSelector('#sp-t');

  /* ---- ô "—" (Hồ sơ v3: bảng giá ở cột Giá · kho) ---- */
  const tab2 = async () => { if (W < 760) { await pg.click('#tab-loai'); await w(); } };
  await open('oc'); await tab2();
  const lg = await txt('[data-testid=pm-lg]');
  ok(/giá đặt riêng/.test(lg) && /tự tính/.test(lg) && /chưa có giá/.test(lg), 'chú thích kiểu ô trên bảng giá');
  const T = '[aria-label="Giá Thợ 1 bịch"]', DL = '[aria-label="Giá Đại lý 1 con"]', na = (s) => pg.evaluate((s) => document.querySelector(s).closest('td').classList.contains('na'), s);
  const tdTxt = (s) => pg.evaluate((s) => document.querySelector(s).closest('td').textContent, s);
  await type(T, '-'); await kb.press('Tab'); await w();
  ok(await val(T) === '—' && await na(T), 'gõ - ở bịch × Thợ → ô "—" nền gạch');
  ok(/chưa có giá · POS tính 60\.000 \(giá lẻ\)/.test(await tdTxt(T)), 'dòng dưới ô: "chưa có giá · POS tính 60.000 (giá lẻ)"');
  await type(T, '55000'); await kb.press('Tab'); await w();
  ok(await val(T) === '55.000' && !(await na(T)), 'gõ số đè lên "—" → giá riêng 55.000');
  await type(T, ''); await kb.press('Backspace'); await kb.press('Tab'); await w();
  ok(await val(T) === '', 'xoá trống → máy tự tính lại');
  await pg.click('#u-na-1'); await w();
  ok(await val('#u-p-1') === '—' && await val(T) === '—', 'nút — cả dòng bịch: mọi ô "—"');
  await pg.click('#u-na-1'); await w();
  ok(await val('#u-p-1') === '60.000' || await val('#u-p-1') === '', 'bấm lại: cả dòng bỏ "—"');
  ok(!(await pg.getAttribute('#u-na-0', 'aria-label') ?? '').includes('Lẻ') && !(await na('[aria-label="Giá Lẻ 1 con"]')), 'dòng đơn vị chính: ô Lẻ (giá gốc) không "—"');
  await type('#u-p-1', '60000'); await kb.press('Tab'); await type(T, '-'); await kb.press('Tab'); await type(DL, '-'); await kb.press('Tab'); await w();
  ok(/chưa có giá · POS tính/.test(await tdTxt(DL)), 'ô "—" Đại lý / con: ghi POS tính giá gì');
  await pg.screenshot({ path: SHOT + `i5b-na-${W}.png`, fullPage: true });
  ok(await noH(), 'hồ sơ không tràn ngang');
  await kb.press('Control+Enter'); await w(250);
  await open('oc'); await tab2();
  ok(await val(T) === '—' && await val(DL) === '—' && await val('#u-p-1') === '60.000', 'lưu rồi mở lại: "—" còn nguyên');

  /* ---- Kho (cột Giá · kho) ---- */
  ok(/đang 840 \(= 8 bịch 40 con\)/.test(await txt('label[for=e-stk]')), 'Tồn hiện tại kèm quy đổi: ' + await txt('label[for=e-stk]'));
  await type('#e-stk', '2 bịch 5');
  ok(/→ 205 con \(= 2 bịch 5 con\) \(−635\) · lưu thành phiếu điều chỉnh/.test(await txt('[data-testid=e-stk-pv]')), 'gõ "2 bịch 5" → 205 con (−635): ' + await txt('[data-testid=e-stk-pv]'));
  await type('#e-stk', '2 hop');
  ok(/không có đơn vị "hop"/.test(await txt('[data-testid=e-stk-pv]')), 'đơn vị không có → báo rõ');
  await kb.press('Control+Enter'); await w();
  ok(/tồn không có đơn vị/.test(await txt('#e-err')), 'gõ sai thì không lưu');
  await type('#e-stk', '2 bịch 5');
  ok(await val('#e-why') === 'Kiểm kê thực tế', 'lý do mặc định "Kiểm kê thực tế"');
  await kb.press('Escape'); await w();
  ok(/chưa lưu/.test(await toast()) && await pg.locator('[data-testid=ed]').isVisible(), 'Esc khi đang sửa tồn → nhắc chưa lưu');
  await kb.press('Control+Enter'); await w(250);
  ok(/phiếu điều chỉnh ĐC-\d{4} \(1 dòng tồn · Kiểm kê thực tế\)/.test(await toast()), 'lưu: báo phiếu điều chỉnh có lý do: ' + await toast());
  ok(await pg.inputValue('#c_oc_p_stock') === '205', 'bảng: tồn ốc = 205');

  /* ---- hàng nhiều loại: tồn từng loại trong chi tiết ▸ ---- */
  await open('ong'); await tab2();
  const P2 = W < 760 ? 'm0-' : 'd0-';
  await pg.click(W < 760 ? '#cx-0' : '#ex-0'); await w();
  const o = (/đang (\d+)/.exec(await txt(`label[for=${P2}st]`)) ?? [])[1];
  await type('#' + P2 + 'st', '2 bó 3');
  ok(/→ 23 cây/.test(await txt('#' + P2 + 'st-pv')) && await pg.locator('#' + P2 + 'why').count() === 1, `chi tiết loại: gõ "2 bó 3" → 23 cây (đang ${o}) + ô lý do`);
  await kb.press('Control+Enter'); await w(250);
  ok(/phiếu điều chỉnh ĐC-\d{4}/.test(await toast()), 'lưu tồn loại: phiếu điều chỉnh');
  await open('ong'); await tab2(); await pg.click(W < 760 ? '#cx-0' : '#ex-0'); await w();
  ok(/đang 23/.test(await txt(`label[for=${P2}st]`)), 'mở lại: tồn loại = 23');
  await kb.press('Escape'); await w(200);

  /* ---- hàng mới: tồn đầu ---- */
  await kb.press('Alt+a'); await w(250);
  await pg.fill('#e-name', 'Đinh thép e2e ' + W);
  await pg.click('#e-cat'); await w(80); await kb.type('inox'); await w(); await kb.press('Enter'); await w();
  await tab2();
  ok(/^Tồn \(/.test(await txt('label[for=e-stk]')) && !(await pg.locator('#e-why').count()), '(V2-3) hàng mới: ô "Tồn" (tồn hiện tại), không hỏi lý do');
  await type('#e-base', '500'); await type('#e-stk', '1.385');
  ok(/→ 1\.385 cái/.test(await txt('[data-testid=e-stk-pv]')), '"1.385" = 1.385 cái (chấm ngăn nghìn)');
  await kb.press('Control+Enter'); await w(250);
  ok(/Đã thêm Đinh thép e2e .* phiếu điều chỉnh ĐC-\d{4} \(1 dòng tồn · Tồn khi tạo hàng\)/.test(await toast()), 'thêm hàng: phiếu điều chỉnh "Tồn khi tạo hàng": ' + await toast());
  ok(await noH(), 'không tràn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
