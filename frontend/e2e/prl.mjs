/* Lát P · P-3 (DUYỆT WIREFRAME Bán hàng · Lát P, 2026-10-18; thay PRL v1): bảng giá mỗi thương hiệu một cột, thuộc tính theo hàng ngang,
   một ô tìm cho mọi thuộc tính + tên hãng, ⇄ đổi khối, ≥ 2 hãng, ✕ ẩn hãng / "+ hãng", F3 vốn, phím, thêm giỏ, in 3 khổ, mở từ hộp chọn loại,
   Bộ so giá chỉ Chủ (dữ liệu giả chỉ có 1 dòng hàng: kiểm chặn lưu; bộ so giá thật kiểm ở latp-real.mjs). Hàng là ví dụ.
   Chạy: VITE_MOCK=1 npx vite build && npx vite preview --port 4173 & node e2e/prl.mjs */
import { chromium } from 'playwright';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();

for (const [W, H] of [[1440, 900], [390, 844]]) {
  console.log('--', W);
  const phone = W < 640;
  const pg = await br.newPage({ viewport: { width: W, height: H } });
  const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
  const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const modal = () => pg.locator('[data-modal]').last();
  const brands = () => ev(() => [...document.querySelectorAll('[data-testid=pr-table] thead .pb')].map((e) => e.childNodes[0].textContent));
  const rows = () => ev(() => [...document.querySelectorAll('[data-testid=pr-table] tbody tr')].map((r) => r.dataset.row));
  const act = () => ev(() => { const a = document.activeElement; return a?.id === 'pr-f' ? 'f' : a?.closest('td')?.dataset.it; });
  await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
  await kb.press('F4'); await pg.getByLabel('Tìm khách').fill('tung tho'); await modal().getByRole('button', { name: /Anh Tùng – thợ điện/ }).click(); await w();
  if (await pg.locator('[data-modal]').count()) { await modal().getByRole('button', { name: 'XÁC NHẬN' }).click(); await w(); }

  await pg.locator('#q').click(); await kb.press('Escape'); await pg.locator('body').click({ position: { x: 2, y: H - 80 } });
  await kb.press('Alt+b'); await w();
  ok(/Bảng giá · Ống nước PVC/.test(await modal().textContent()) && /nhóm Thợ/.test(await modal().textContent()), 'Alt+B: bảng giá dòng hàng, giá nhóm Thợ của khách');
  ok((await act()) === 'f', 'con trỏ ở ô tìm');
  ok(/Ống nước PVC/.test(await pg.getByTestId('pr-src').textContent()), '① chip nguồn: dòng hàng');
  const th = await ev(() => [...document.querySelectorAll('[data-testid=pr-table] thead th.pp')].map((x) => x.textContent));
  ok(/Đường kính/.test(th[0]) && /Độ dày/.test(th[1]), 'cột trái = thuộc tính thật (Đường kính · Độ dày), không còn "Phi / Dày" cố định');
  if (!phone) {
    ok((await brands()).join(',') === 'BÌNH MINH,HOA SEN,ĐẠT HOÀ,STOMAN', 'mỗi thương hiệu một cột');
    ok(await ev(() => getComputedStyle(document.querySelector('[data-testid=pr-table] thead th')).position === 'sticky'), 'tiêu đề bảng đứng yên');
    ok(!(await pg.getByTestId('pr-brand').count()), 'C2: không còn dòng chip Hãng (ẩn hãng bằng ✕ trên cột)');
  } else ok((await brands()).length === 1 && await pg.getByTestId('pr-brand').isVisible(), 'điện thoại: mỗi lần một hãng, chip hãng là tab');
  await kb.type('21 1.8'); await w();
  ok(JSON.stringify(await rows()) === '["21|1.8"]', 'một ô tìm cho mọi thuộc tính: "21 1.8" → 1 hàng Ø21 · 1.8');
  if (!phone) ok((await pg.locator('td[data-it="ong-hs|21-1.8"]').textContent()).includes('★') && !(await pg.locator('td[data-it="ong|21-1.8"]').count() && (await pg.locator('td[data-it="ong|21-1.8"]').textContent()).includes('★')), '★ ở hãng rẻ nhất cùng hàng (Hoa Sen 1.8)');
  await pg.fill('#pr-f', '21'); await w();
  ok((await rows()).every((r) => r.startsWith('21|')) && (await rows()).length >= 4, 'gõ 21 → chỉ các hàng Ø21');
  ok((await pg.locator('td[data-it="ong|21-1.6"] b').first().textContent()).startsWith('36.100'), 'giá theo nhóm Thợ (BM Ø21/1.6 = 36.100)');
  if (!phone) {
    await pg.fill('#pr-f', 'hoa sen'); await w();
    ok((await brands()).join() === 'HOA SEN', 'gõ tên hãng → chỉ cột hãng đó');
    await pg.fill('#pr-f', '999'); await w();
    ok(/Không có "999".*Đường kính/.test(await pg.getByTestId('pr-miss').textContent()), 'không khớp → báo đúng tên thuộc tính');
    await pg.fill('#pr-f', '21'); await w();
    await kb.press('ArrowDown'); await w();
    ok((await act()) === 'ong-hs|21-1.5', '↓ vào bảng: ô đầu (hàng Ø21 · 1.5, hãng đầu có hàng này: Hoa Sen)');
    await kb.press('ArrowRight'); await w();
    ok((await act()) === 'ong-dh|21-1.5', '→ sang hãng bên cạnh cùng hàng (Đạt Hoà)');
    await kb.type('5'); await kb.press('ArrowDown'); await w();
    ok((await act()) === 'ong-dh|21-2.5', 'gõ 5, ↓: xuống ô kế của cùng hãng (Đạt Hoà 2.5)');
    await kb.press('ArrowLeft'); await w();
    ok((await act()) === 'ong-hs|21-2.5', '← sang hãng bên trái cùng hàng (Hoa Sen 2.5)');
    await kb.type('3'); await kb.press('+'); await w();
    ok((await pg.getByLabel('SL Hoa Sen Ø21/2.5').inputValue()) === '4', 'gõ 3, + = 4');
    await kb.press('Enter'); await w();
    ok((await act()) === 'f' && /Đã chọn 2/.test(await pg.getByTestId('pr-sum').textContent()), 'Enter về ô tìm; chân hộp: đã chọn 2 dòng');
    await kb.down('F3'); await w();
    ok(/Vốn .* · lãi \d+%/.test(await pg.locator('td[data-it="ong|21-1.6"]').textContent()), 'giữ F3: ô có vốn / lãi');
    await kb.up('F3'); await w();
    await pg.getByLabel('Ẩn cột Đạt Hoà').click(); await w();
    ok((await brands()).join(',') === 'BÌNH MINH,HOA SEN,STOMAN' && await pg.getByTestId('pr-unhide').isVisible(), 'C2: ✕ trên cột ẩn Đạt Hoà, có chip "+ Đạt Hoà"');
    await pg.fill('#pr-f', ''); await w();
    const n0 = (await rows()).length;
    await pg.check('#pr-two'); await w();
    ok((await rows()).length < n0 && !(await rows()).some((r) => /^(9|10|11)\|/.test(r)), 'B4 "chỉ hàng có ≥ 2 hãng": bỏ Ø9 / Ø10 / Ø11');
    await pg.uncheck('#pr-two'); await w();
    await pg.click('#pr-ax'); await w();
    ok(/Độ dày/.test(await pg.locator('[data-testid=pr-table] thead th.pp').first().textContent()) && /Ống nước PVC/.test(await ev(() => localStorage.getItem('spos.prl.ax'))), '⇄ đổi khối: Độ dày làm khối, nhớ theo dòng hàng');
    await pg.click('#pr-ax'); await w();
    await kb.press('Alt+p'); await w();
    const prt = () => modal().locator('.prt').first().textContent();
    ok(/BẢNG GIÁ ỐNG NƯỚC PVC/.test(await modal().textContent()) && (await modal().locator('.prt-pl thead th.bs').count()) === 3 && !/Đạt Hoà/.test(await prt()) && !/tồn \d|V [A-Z]{2}/.test(await prt()) && !/Ø9\b/.test(await prt()),
      'Alt+P In: A4 mỗi hãng đang hiện một cột, không vốn / tồn, mặc định chỉ hàng ≥ 2 hãng');
    await modal().getByRole('radio', { name: /K80/ }).click(); await w();
    ok((await modal().locator('.prt-plb').count()) === 3, 'khổ K80: in lần lượt từng hãng');
    await kb.press('Escape'); await w();
    ok((await pg.locator('[data-modal]').count()) === 1, 'Esc đóng hộp in, bảng giá vẫn mở');
    await kb.press('Control+Enter'); await w(250);
    const lt = await pg.locator('[data-testid=line]').allTextContents();
    ok(!(await pg.locator('[data-modal]').count()) && lt.some((t) => t.includes('Đạt Hoà Ø21/1.5')) && lt.some((t) => t.includes('Hoa Sen Ø21/2.5')), 'Ctrl+Enter: thêm 2 dòng vào giỏ đúng hãng / loại');
  } else {
    await kb.press('ArrowDown'); await w(); await kb.press('ArrowRight'); await w();
    ok((await brands()).join() === 'HOA SEN', 'điện thoại: → đổi sang hãng kế (Hoa Sen)');
    await pg.getByTestId('pr-brand').getByRole('button', { name: 'Stoman' }).click(); await w();
    ok((await brands()).join() === 'STOMAN', 'điện thoại: chip hãng là tab');
    ok(await ev(() => { const e = document.querySelector('.prlw'); return e.scrollWidth <= e.clientWidth + 1; }), 'điện thoại: bảng không cuộn ngang');
    await kb.press('Escape'); await w();
  }
  /* Bộ so giá: chỉ Chủ; chọn 1 dòng → chưa lưu được (cần ≥ 2 dòng có thuộc tính chung). Điện thoại: "+ Bộ so giá" nằm trong hộp chọn nguồn (Lát P2) */
  await kb.press('Alt+b'); await w();
  if (phone) { await pg.click('#pr-more'); await w(); }
  await pg.click('#pr-newset'); await w();
  await pg.fill('#ps-n', 'Thử'); await pg.getByTestId('ps-lines').getByText('Ống nước PVC').click(); await w();
  ok(/ít nhất 2/.test(await pg.getByTestId('ps-msg').textContent()) && await pg.locator('#ps-save').isDisabled(), 'Bộ so giá: 1 dòng → báo "ít nhất 2", chưa cho lưu');
  await kb.press('Escape'); await w(); await kb.press('Escape'); await w();
  /* mở từ hộp chọn loại, lọc sẵn giá trị đang lọc */
  await pg.locator('#q').click(); await pg.fill('#q', 'ong hoa sen'); await kb.press('Enter'); await w();
  await modal().locator('[data-testid=v-chips]').first().getByRole('button', { name: 'Ø27' }).click(); await w();
  if (phone) { await pg.getByTestId('v-menu').locator('summary').click(); await pg.getByTestId('v-menu').getByRole('button', { name: /Bảng giá/ }).click(); } else await pg.getByTestId('v-prl').click();
  await w();
  ok(/Bảng giá/.test(await modal().textContent()) && (await pg.inputValue('#pr-f')) === '27' && (await rows()).every((r) => r.startsWith('27|')), 'C1 nút "Bảng giá" trong hộp chọn loại: mở bảng giá lọc sẵn Ø27');
  await kb.press('Escape'); await w();
  /* Lát P2: dữ liệu giả nay mọi hàng nhiều loại đều có dòng hàng; dòng 1 hãng (sơn) vẫn có nút Bảng giá (bảng tự tách cột) */
  await pg.locator('#q').click(); await pg.fill('#q', 'son nuoc kova'); await kb.press('Enter'); await w();
  ok(phone || (await pg.getByTestId('v-prl').count()) === 1, 'dòng 1 hãng vẫn có nút Bảng giá');
  await kb.press('Escape'); await w();
  /* Người nhà: không tạo / sửa bộ so giá (A2) */
  await pg.getByRole('button', { name: 'Mở menu chức năng' }).click(); await pg.locator('label:has-text("Vai trò") select').selectOption('nha'); await pg.getByRole('button', { name: 'Đóng menu' }).click(); await w();
  await kb.press('Alt+b'); await w();
  if (phone) { await pg.click('#pr-more'); await w(); }
  ok(!(await pg.locator('#pr-newset').count()), 'A2 Người nhà: không có "+ Bộ so giá"');
  await kb.press('Escape'); await w();
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth), 'trang không cuộn ngang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
/* mẫu in */
const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
await pg.goto(URL + '#/mau-in'); await pg.locator('[data-t="Bảng giá tư vấn (theo dòng hàng)"]').click(); await pg.waitForTimeout(150);
const r = await pg.evaluate(() => ({ a4: document.querySelectorAll('[data-testid=previews] [data-size=A4] .prt-pl thead th.bs').length, k80: document.querySelectorAll('[data-size=K80] .prt-plb').length, a5: document.querySelectorAll('[data-size=A5] .prt-plb').length }));
ok(r.a4 === 4 && r.k80 === 4 && r.a5 === 4, 'Mẫu in "Bảng giá tư vấn": A4 mỗi hãng một cột, A5 + K80 lần lượt 4 hãng ' + JSON.stringify(r));
await br.close();
console.log(fail ? fail + ' FAIL' : 'ALL PASS');
process.exit(fail ? 1 : 0);
