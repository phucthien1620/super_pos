/* POS đợt 3 ("đồng ý Đ3-1…Đ3-5", 2026-10-25; DUYỆT WIREFRAME POS đợt 24/10, pos.html), dữ liệu giả.
   Đ3-3 ô hàng: 📝 ghi chú hàng × khách · tồn 0 chỉ "Hết" · Báo hết → "✓ Đã báo" (vào Cần mua); tồn đổi thì hiện lại (d3-real).
   Đ3-2 bán theo dải: a25 / 2*b52 / rang b52 ở ô tìm → giỏ; trùng → T / R; hết → số gần 1 / 2; ⓘ cách tính giá ở dòng giỏ; hộp chọn loại không có chip Số.
   Đ3-5 in bảo hành: tự tick Phiếu bảo hành · ô "In dòng bảo hành trên bill" (mặc định ở Mẫu in › Bill khách, đổi từng lần in) · nhắc khai Thông tin cửa hàng.
   Hàng là ví dụ; cách làm dùng cho mọi hàng. */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = await chromium.launch();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 250) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const tile = (pid) => pg.locator(`[data-pid="${pid}"]`).first();
  const find = async (q) => { await pg.locator('#q').click(); await pg.fill('#q', q); await w(300); };
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* ---------- Đ3-3 ô hàng ---------- */
  await find('van khoa');
  ok(/^Hết$/m.test(await tile('van').innerText()) && !/âm kho/.test(await tile('van').innerText()), 'tồn 0: ô chỉ ghi "Hết"');
  await tile('van').getByTestId('t-rep').click(); await w();
  ok(/Đã báo hết hàng: Van khoá nước/.test(await toast()) && await tile('van').getByTestId('t-rep-ok').isVisible() && !(await tile('van').getByTestId('t-rep').count()), 'Báo hết → "✓ Đã báo"');
  /* tồn đổi → nút hiện lại: kiểm ở d3-real (bản giả không trừ tồn khi bán) */
  /* 📝 ghi chú hàng × khách */
  ok(!(await pg.getByTestId('t-note').count()), 'khách lẻ: không có 📝');
  await pg.locator('#q').focus(); await kb.press('F4'); await pg.fill('[aria-label="Tìm khách"]', '412'); await pg.click('text=Anh Tùng – thợ điện'); await w(400);
  for (let i = 0; i < 3 && (await pg.locator('[data-modal]').count()); i++) { await kb.press('Escape'); await w(); }
  await find('ong binh minh');
  const nt = tile('ong').getByTestId('t-note');
  ok(await nt.isVisible() && (await nt.innerText()) === '2' && await nt.locator('svg').count() === 1 /* POS-2 C1: icon nét + số, không emoji */ && /Lấy loại 2/.test(await nt.getAttribute('title')) && /Ø27/.test(await nt.getAttribute('title')), '📝2 luôn hiện trên ô (khách có 2 ghi chú hàng này), rê chuột đọc được');
  await nt.click(); await w();
  ok(/Ống PVC Bình Minh · Anh Tùng.*Lấy loại 2/.test(await toast()) && !(await pg.locator('[data-modal]').count()), 'bấm 📝: hiện danh sách ghi chú, không mở hộp chọn loại');
  /* ---------- Đ3-2 bán theo dải (hàng có Khung & giá) ---------- */
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  const cart = () => ev(() => [...document.querySelectorAll('[data-testid=line]')].map((x) => x.querySelector('[data-testid=ln-name]').textContent.replace('ⓘ', '').trim() + ' × ' + x.querySelector('[aria-label="Số lượng"]').value));
  const typeQ = async (t) => { await pg.locator('#q').click(); await pg.fill('#q', t); await w(300); };
  await typeQ('a26');
  ok(await tile('cuaro').isVisible() && await pg.locator('[data-testid=kid][data-vid="Trơn-A-26"]').isVisible(), 'gõ mã dải "a26": lưới hiện hàng + ô loại Trơn A26');
  await kb.press('Enter'); await w();
  ok(/Dây cuaro Bando.*Trơn\/A\/26.* × 1$/m.test((await cart()).join('|')) && !(await pg.locator('[data-modal]').count()) && (await pg.inputValue('#q')) === '', 'Enter: một loại còn hàng → vào giỏ luôn, không mở hộp');
  await typeQ('2*b52'); await kb.press('Enter'); await w();
  ok(await pg.getByTestId('band').isVisible() && /Chọn loại · 2 sợi/.test(await pg.locator('[data-modal]').innerText()), '"2*b52" trùng Trơn / Răng → hộp chọn nhanh, SL 2');
  ok(await pg.getByTestId('band-near').isVisible() && /1\s*Răng B51 \(2\)[\s\S]*2\s*Răng B53 \(4\)/.test(await pg.getByTestId('band-near').innerText()), 'Răng B52 hết → gợi ý số gần còn hàng B51 (2) · B53 (4)');
  await kb.press('t'); await w();
  ok((await cart()).some((x) => /Trơn\/B\/52.* × 2$/.test(x)) && !(await pg.locator('[data-modal]').count()), 'phím T → Trơn B52 × 2 vào giỏ');
  await typeQ('rang b52'); await kb.press('Enter'); await w();
  ok(await pg.getByTestId('band').isVisible() && (await pg.getByTestId('band-pick').count()) === 1, '"rang b52": chỉ Răng, hết hàng → hộp gợi ý số gần');
  await kb.press('2'); await w();
  ok((await cart()).some((x) => /Răng\/B\/53/.test(x)), 'phím 2 → lấy số gần Răng B53');
  await typeQ('52b'); await kb.press('Escape'); await w();
  /* ⓘ cách tính giá ở dòng giỏ (không in bill) */
  const kh = await ev(() => [...document.querySelectorAll('[data-testid=ln-kh]')].map((x) => x.getAttribute('title')).join(' | '));
  ok(/52 × 1\.100 = 57\.200 → làm tròn 58\.000/.test(kh) && /giá sợi dải 20–30 = 25\.000/.test(kh), 'dòng giỏ có ⓘ cách tính giá (theo số → làm tròn · giá sợi)');
  ok(await ev(() => [...document.querySelectorAll('[data-testid=line]')].some((x) => x.querySelector('[aria-label="Đơn giá"]').value === '58.000')), 'Trơn B52: 58.000 / sợi');
  /* hộp chọn loại của hàng có thuộc tính kiểu Số: không có dòng chip Số */
  await typeQ('day cuaro'); await kb.press('Enter'); await w(400);
  ok(await pg.getByTestId('v-chips').count() > 0 && !/Số \(inch\)/.test(await ev(() => [...document.querySelectorAll('[data-testid=v-chips]')].map((x) => x.textContent).join('|'))), 'hộp chọn loại: thuộc tính kiểu Số không có dòng chip');
  await kb.press('Escape'); await w();
  for (let i = 0; i < 3 && (await pg.locator('[data-modal]').count()); i++) { await kb.press('Escape'); await w(); }
  /* ---------- Đ3-5 in bảo hành ---------- */
  await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  const pay = async () => { await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); };
  const finish = async () => { await pg.click('#py-ok'); await w(600); const r = await pg.getByTestId('receipt').innerText(); for (let i = 0; i < 4 && (await pg.locator('[data-modal]').count()); i++) { await kb.press('Escape'); await w(); } return r; };
  await find('bong den led'); await tile('den').click({ position: { x: 24, y: 14 } }) /* POS-2: giữa ô có nhãn BH (bấm nhãn = đọc điều kiện) */; await w();
  await pay(); await kb.press('Alt+i'); await w();
  const prt = pg.getByTestId('pay-prt');
  ok(await prt.getByRole('checkbox', { name: 'Phiếu bảo hành', exact: true }).isChecked(), 'bill có hàng bảo hành → tự tick Phiếu bảo hành');
  ok(await pg.locator('#op-warl').isChecked() && /tắt: bill chỉ ghi "Kèm phiếu bảo hành"/.test(await pg.getByTestId('py-warl').innerText()), 'tab In: "In dòng bảo hành trên bill" bật sẵn (mặc định Mẫu in)');
  ok(await pg.getByTestId('py-noshop').isVisible(), 'chưa khai Thông tin cửa hàng → nhắc ở tab In');
  await pg.uncheck('#op-warl');
  let rc = await finish();
  ok(/Kèm phiếu bảo hành/.test(rc) && !/BH Bóng/.test(rc), 'tắt dòng BH cho lần in này → bill chỉ ghi "Kèm phiếu bảo hành"');
  await find('bong den led'); await tile('den').click({ position: { x: 24, y: 14 } }) /* POS-2: giữa ô có nhãn BH (bấm nhãn = đọc điều kiện) */; await w(); await pay();
  ok(await pg.locator('#op-warl').isChecked(), 'bill sau: lại theo mặc định Mẫu in (bật)');
  rc = await finish();
  ok(/BH Bóng đèn LED 9W: 12 tháng/.test(rc), 'bật: bill in dòng "BH <hàng>: 12 tháng"');
  await find('keo'); await tile('keo').click(); await w(); await pay(); await kb.press('Alt+i'); await w();
  ok(!(await pg.getByTestId('py-warl').count()) && !(await pg.getByTestId('pay-prt').getByRole('checkbox', { name: 'Phiếu bảo hành', exact: true }).isChecked()), 'bill không có hàng bảo hành: không có ô dòng BH, không tick Phiếu bảo hành');
  await kb.press('Escape'); await w();
  /* Mẫu in › Bill khách: khối mới "Dòng bảo hành trên bill" (mặc định cho mọi lần in) */
  await pg.goto(URL + '#/mau-in'); await pg.locator('[data-t="Bill khách"]').click(); await w();
  const cb = pg.getByLabel('Dòng bảo hành trên bill (mặc định · đổi được lúc in)');
  ok(await cb.isChecked() && /Kèm phiếu|(^|\n)BH .+tháng/.test(await pg.getByTestId('previews').innerText()), 'Mẫu in › Bill khách có khối "Dòng bảo hành trên bill", xem trước có dòng BH');
  await cb.uncheck(); await w();
  ok(/Kèm phiếu bảo hành/.test(await pg.getByTestId('previews').innerText()), 'tắt ở Mẫu in → xem trước chỉ "Kèm phiếu bảo hành"');
  await pg.goto(URL); await pg.waitForSelector('[data-pid]'); await w(400); for (let i = 0; i < 4 && (await pg.locator('[data-modal]').count()); i++) { await kb.press('Escape'); await w(); }
  await find('bong den led'); await tile('den').click({ position: { x: 24, y: 14 } }) /* POS-2: giữa ô có nhãn BH (bấm nhãn = đọc điều kiện) */; await w(); await pay(); await kb.press('Alt+i'); await w();
  ok(!(await pg.locator('#op-warl').isChecked()), 'POS: ô dòng BH lấy mặc định mới từ Mẫu in (tắt)');
  await kb.press('Escape'); await w();
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
