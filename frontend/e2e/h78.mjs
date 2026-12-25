/* H7 Mã số + H8 mã vạch (DUYỆT WIREFRAME Hàng hoá 2026-10-11; "đồng ý T-1…T-6"), dữ liệu giả:
   hồ sơ: Mã số máy cấp (không sửa), danh sách mã vạch hàng / từng loại (mã hãng quét + Enter, chọn đơn vị quét ra, chặn trùng, mã tự sinh 828…)
   · ⋯ › Mã số & mã vạch (tiền tố, xem trước, cảnh báo ngoài 200–299) · cột Mã số (mặc định ẩn) · POS quét mã nào cũng ra đúng hàng · loại · đơn vị, gõ Mã số
   · In tem: Mã vạch Tự động / Luôn tự sinh / Luôn mã hãng. Hàng là ví dụ; cách làm dùng cho mọi hàng. Máy chủ: h78-real.mjs. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
const ean = (s) => { let t = 0; for (let i = 0; i < 12; i++) t += +s[i] * (i % 2 ? 3 : 1); return s + ((10 - (t % 10)) % 10); };
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const D = W > 760, ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 200) => pg.waitForTimeout(t);
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
  const noH = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const tab2 = async () => { if (!D) { await pg.click('#tab-loai'); await w(); } };
  const open = async (q) => { await pg.evaluate(() => { location.hash = '#/'; }); await w(); await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(400); await pg.fill('#q', q); await w(); await pg.press('#q', 'Enter'); await w(500); };
  const ki = (k) => pg.evaluate(([k, d]) => +(document.querySelector(d ? `[data-testid=v-t] tr[data-k="${k}"] [id^=ex-]` : `[data-testid=v-cards] [data-k="${k}"] [id^=cx-]`)?.id.split('-')[1] ?? -1), [k, D]);
  const det = async (k) => { const i = await ki(k); await pg.click((D ? '#ex-' : '#cx-') + i); await w(); return (D ? 'd' : 'm') + i + '-'; };
  const rows = (tid) => pg.evaluate((t) => [...document.querySelectorAll(`[data-testid="${t}"] tr[data-bc]`)].map((r) => r.dataset.bc + '|' + r.textContent.replace(/\s+/g, ' ').trim()), tid);
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* ---------- hàng thường: Bóng đèn LED (cái / hộp 10) ---------- */
  await open('bong den led');
  await tab2();
  const no = await txt('[data-testid=e-no]');
  ok(/^HH\d{5}$/.test(no), 'Mã số máy cấp, chỉ xem: ' + no);
  let r = await rows('e-bars');
  ok(r.length === 2 && /mã hãng/.test(r[0]) && r[1].startsWith(ean('20' + no.slice(2) + '00000')) && /tự sinh/.test(r[1]), 'danh sách mã: mã hãng cũ + mã tự sinh 20 + Mã số + 000 + số kiểm tra: ' + r.join(' / '));
  await pg.fill('#e-bar-in', '123'); await kb.press('Enter'); await w();
  ok(/8–14 chữ số/.test(await txt('[data-testid=e-bar-err]')), 'mã sai dạng → báo 8–14 chữ số');
  await pg.fill('#e-bar-in', '8936012345688'); await kb.press('Enter'); await w();
  ok(/Trùng: mã đã thuộc Ống PVC Bình Minh Ø21\/1.6/.test(await txt('[data-testid=e-bar-err]')), 'mã đã thuộc loại hàng khác → chặn, nói rõ hàng · loại');
  await pg.fill('#e-bar-in', '8930000000999'); await kb.press('Enter'); await w();
  ok((await rows('e-bars')).length === 3 && await pg.evaluate(() => document.activeElement.id === 'e-bar-in' && document.activeElement.value === ''), 'Enter thêm mã hãng, con trỏ ở lại ô quét (quét liền nhiều mã)');
  await pg.selectOption('[aria-label="Đơn vị của mã 8930000000999"]', 'hộp'); await w();
  ok(/1 hộp/.test((await rows('e-bars')).find((x) => x.startsWith('8930000000999'))), 'chọn đơn vị: mã thùng / hộp → quét ra 1 hộp');
  ok(await noH(), 'không tràn ngang (hồ sơ hàng thường)');
  await kb.press('Control+Enter'); await w(400);
  ok(/Đã lưu Bóng đèn LED/.test(await toast()), 'Ctrl+Enter lưu');

  /* ---------- hàng nhiều loại: mã theo loại ---------- */
  await open('ong pvc binh minh');
  await tab2();
  const pf = await det('21-1.6');
  ok(/^HH\d{5}-\d{2}$/.test(await txt(`[data-testid=${pf}no]`)), 'chi tiết loại: Mã số loại = Mã số hàng + -số loại: ' + await txt(`[data-testid=${pf}no]`));
  r = await rows(pf + 'bars');
  ok(r.length === 3 && /1 bó/.test(r[1]) && /tự sinh/.test(r[2]), 'loại Ø21/1.6: 2 mã hãng (cây, bó) + mã tự sinh: ' + r.join(' / '));
  ok(await noH(), 'không tràn ngang (chi tiết loại)');
  await kb.press('Escape'); await w(); await kb.press('Escape'); await w(300);

  /* ---------- ⋯ › Mã số & mã vạch (Chủ) + cột Mã số ---------- */
  await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(400);
  await pg.click('#b-more'); await w(); await pg.click('#b-codecfg'); await w();
  ok(/^HH\d{5}$/.test(await txt('[data-testid=cf-no-pv]')) && (await txt('[data-testid=cf-bar-pv]')).startsWith('20') && await pg.locator('[data-testid=cf-warn]').count() === 0, 'hộp tiền tố: xem trước Mã số + mã vạch kế tiếp; mặc định 20 trong dải 200–299 → không cảnh báo');
  await pg.fill('#cf-bar', '2'); await w();
  ok(await pg.isDisabled('#cf-go') && /2–4 chữ số/.test(await txt('#cf-pv')), 'tiền tố sai → khoá LƯU');
  await pg.fill('#cf-bar', '282'); await w();
  ok(!(await pg.locator('[data-testid=cf-warn]').count()), 'tiền tố 282 (trong dải nội bộ) → hết cảnh báo');
  await kb.press('Escape'); await w();
  if (D) {
    ok(!(await pg.locator('td[data-l="Mã số"]').count()), 'cột Mã số mặc định ẩn');
    await pg.click('#b-cols'); await w(); await pg.getByRole('checkbox', { name: 'Mã số' }).check(); await w(); await kb.press('Escape'); await w();
    ok(/^HH\d{5}$/.test(await txt('td[data-l="Mã số"]')), 'bật cột Mã số → hiện HH…');
  }

  /* ---------- POS: quét ---------- */
  await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForSelector('[data-pid]'); await w(300);
  const lines = () => pg.evaluate(() => [...document.querySelectorAll('[data-testid=line]')].map((x) => ((n) => { n.querySelector('[data-testid=al]')?.remove(); return n.textContent; })(x.querySelector('[data-testid=ln-name]').cloneNode(true)).replace(/—.*/, '').trim() + '|' + (x.querySelector('[data-testid=ln-per] select')?.value ?? x.querySelector('[data-testid=ln-per]').textContent.replace('/', '').trim())));
  await pg.fill('#q', '8936012345688'); await kb.press('Enter'); await w(300);
  ok((await lines()).includes('Ống PVC Bình Minh Ø21/1.6|bó') && /Đã thêm 1 bó Ống PVC Bình Minh/.test(await toast()), 'quét mã bó của loại Ø21/1.6 → giỏ 1 bó đúng loại: ' + (await lines()).join(' '));
  await pg.fill('#q', '8930000000999'); await kb.press('Enter'); await w(300);
  ok((await lines()).includes('Bóng đèn LED 9W|hộp'), 'quét mã hộp vừa thêm của Bóng đèn → 1 hộp');
  await pg.fill('#q', no); await kb.press('Enter'); await w(300);
  ok((await lines()).includes('Bóng đèn LED 9W|cái'), 'gõ Mã số ' + no + ' → Bóng đèn (đơn vị bán mặc định)');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));

  /* ---------- In tem: chọn mã vạch ---------- */
  await pg.evaluate(() => { location.hash = '#/hang-hoa?tem=ong:21-1.6,ong:27-1.8,den&kind=sp'; }); await pg.waitForSelector('[data-testid=tem-rows]'); await w(300);
  const bc = (k) => pg.evaluate((k) => document.querySelector(`[data-testid=tem-rows] tr[data-key="${k}"] td:nth-child(3)`)?.textContent.replace(/\s+/g, ' '), k);
  ok(/^8936012345671 mã hãng/.test(await bc('ong|21-1.6')) && /^20\d{11} tự sinh/.test(await bc('ong|27-1.8')), 'Tự động: loại có mã hãng (đơn vị chính) in mã hãng, không thì tự sinh');
  await pg.getByRole('radio', { name: 'Luôn tự sinh' }).click(); await w();
  ok(/^20\d{11} tự sinh/.test(await bc('ong|21-1.6')), 'Luôn tự sinh: in mã 20…');
  await pg.getByRole('radio', { name: 'Luôn mã hãng' }).click(); await w();
  ok(/^1 tem chưa có mã hãng/.test(await txt('[data-testid=tm-fb]')), 'Luôn mã hãng: loại chưa có mã hãng → in tự sinh, báo số tem');
  await pg.getByRole('radio', { name: 'Tự động (hãng nếu có)' }).click(); await w();
  ok(await noH(), 'không tràn ngang (In tem)');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
