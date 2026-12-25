/* GY-1 trên MÁY CHỦ THẬT ("đồng ý GY-C1…C4", wireframe gop-y-1.html):
   C1 ☰ menu không còn Tiếp nhận · nút POS + Alt+Z mở hộp tiếp nhận · Đối tác: Khách / NCC cuộn trong cột, Tổng nợ đứng yên ở chân, theo bộ lọc ·
   C2 Báo cáo: Năm nay DL 12 cột / ÂL 12–13 cột, nhãn tháng · chia theo Khách hàng (Cộng = thẻ, tìm, lọc nhóm, bấm → hồ sơ) / Nhóm khách (bấm → lọc) ·
   tab Mua hàng (thẻ = máy chủ, tìm NCC, nhóm hàng Cộng = thẻ, Excel) ·
   C3 giỏ POS: nhãn BH theo hàng · đổi bảo hành chỉ lần này (nhãn "· lần này", HĐ chốt số mới) · số khác gõ sai báo lỗi · đặt làm mặc định (sửa hàng) ·
   C4 phiếu Chờ giao: Khách tự lấy (còn phải trả = COD − phí, thu CK → Xong · khách tự lấy; đã trả phí → hoàn) · Huỷ đơn (bắt lý do, hàng về kho, hoàn) ·
   cột Xong lọc · Đang giao không có 2 nút · nhân viên huỷ đơn cần PIN Chủ · chống tràn 1440 + 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, f = (n) => Math.round(n).toLocaleString('vi-VN');
/* đủ khách để danh sách phải cuộn */
for (let i = 0; i < 26; i++) {
  const id = (await call('POST', 'sales/customers', { name: `Khách GY ${T}-${String(i).padStart(2, '0')}`, type: 'than', group: i % 3 ? 'Lẻ' : 'Thầu', member: false, limit: 0, notes: [], billOpts: {}, addrs: [] })).id;
  if (i < 4) await call('POST', 'sales/adjs', { cid: id, amt: 100000 * (i + 1), why: 'Nợ đầu kỳ', dau: true });
}
/* C2: khách Thầu + khách mua nhanh hôm nay · NCC + phiếu nhập hôm nay */
const kT = (await call('POST', 'sales/customers', { name: `Thầu GY ${T}`, type: 'than', group: 'Thầu', member: false, limit: 0, notes: [], billOpts: {}, addrs: [], phones: [{ n: `0977${String(T).padStart(5, '0')}1`, lb: 'Chính' }] })).id;
const sell = (uid, cid, n) => call('POST', 'sales/invoices', { uid, cid, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: n, total: 24000 * n }], need: 24000 * n, pay: { cash: 24000 * n }, discount: { type: 'vnd', val: 0 } });
await sell(`gy-${T}-a`, kT, 3); await sell(`gy-${T}-b`, 'walk', 1);
const sidG = (await call('POST', 'purchase/suppliers', { name: `NCC GY ${T}`, phone: `0288${String(T).padStart(5, '0')}2`, term: 30 })).id;
await call('POST', 'purchase/receipts', { uid: `gy-pn-${T}`, sid: sidG, lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 5, price: 15000, dT: '%', dV: 0, upd: false }], dT: '%', dV: 0, fee: 0, feeTo: 'other', feeBy: 'value', pay: 0, payM: 'Tiền mặt' });
const iso0 = new Date().toLocaleDateString('sv');
/* C3: hàng bảo hành 6 tháng riêng, mỗi khổ màn một hàng */
const war = async (k) => { const id = `gyw${T}${k}`; await call('POST', 'catalog/products', { id, code: `GYW-${T}-${k}`, name: `Máy khoan GY ${T}${k}`, cat: 'dn-van', base: 50000, floor: 0, costFix: 30000, alias: '', spec: '', brand: '',
  units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: '6 tháng', warrantyOwn: true, gp: {} }); await call('POST', 'inventory/adjust', { why: 'Tồn đầu (e2e)', lines: [{ pid: id, v: 9 }] }); return id; };
/* C4: bill giao tận nơi phí 30.000 khách chịu */
const DL = { on: true, name: 'Anh Tùng GY', phone: '0903000412', addr: '12 Lê Lợi', note: '', fee: 30000, feeBy: 'Khách', cod: true };
const ship = async (u, pay) => (await call('POST', 'sales/invoices', { uid: `gy-s-${T}-${u}`, cid: 'walk', walk: { name: 'Anh Tùng GY', phone: '0903000412' }, group: 'Lẻ',
  lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 2, total: 48000 }], need: 78000, pay, discount: { type: 'vnd', val: 0 }, delivery: DL }));
const SH = {};
for (const W of [1440, 390]) SH[W] = { a: await ship(W + 'a', { cash: 28000, cod: 50000 }), b: await ship(W + 'b', { cash: 78000 }), c: await ship(W + 'c', { cash: 28000, cod: 50000 }), d: await ship(W + 'd', { cash: 78000 }) };
const stk = async () => (await call('GET', 'catalog/products')).find?.((x) => x.id === 'keo')?.stock;
const PW = { 1440: await war(1440), 390: await war(390) }; /* tạo trước khi đăng nhập: POS nạp danh mục lúc vào */
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  let ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = (root) => pg.evaluate((root) => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll(root + ' *')].filter((e) => e.offsetParent && e.tagName !== 'INPUT' && !e.closest('.overflow-x-auto,[role=tablist],svg'))
    .every((e) => e.scrollWidth <= e.clientWidth + 2 || getComputedStyle(e).overflowX !== 'visible'), root);
  const oneLine = (root) => pg.evaluate((root) => [...document.querySelectorAll(`${root} .num,${root} .whitespace-nowrap,${root} .truncate`)].filter((e) => e.offsetParent && !e.closest('table'))
    .every((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size <= 1), root);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/gy1-${W}-${n}.png` }) : null);
  const txt = (s) => pg.locator(s).first().innerText().catch(() => '');
  const menu = () => pg.locator('aside[aria-label="Menu chức năng"]');
  const inView = (s) => pg.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return !!r && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 1; }, s);
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    /* C1 · menu + POS */
    await pg.getByRole('button', { name: 'Mở menu chức năng' }).first().click(); await w();
    ok(!(await menu().getByRole('button', { name: /Tiếp nhận/ }).count()) && await menu().getByRole('button', { name: 'Dịch vụ (sửa / BH)', exact: true }).count() === 1, `${W}: ☰ menu không còn Tiếp nhận sửa / BH, còn Dịch vụ`);
    await kb.press('Escape'); await w();
    if (W >= 640) { await pg.getByTestId('tb-tra').click(); await w(200); await pg.getByTestId('tm-z').click(); await w(800); } /* PSX-1: Sửa / BH trong Tra cứu ▾ */
    else { await pg.getByTestId('umenu').click(); await w(); await pg.getByRole('menuitem', { name: /Sửa \/ BH/ }).click(); await w(800); }
    ok(/Món đang giữ/.test(await txt('[data-modal]')), `${W}: nút Sửa / BH → hộp Món đang giữ (DV-7B)`);
    await pg.getByTestId('hold-new').click(); await w(800);
    ok(/Tiếp nhận/.test(await txt('[data-modal]')), `${W}: ${W >= 640 ? 'nút thanh trên' : 'menu người dùng'} → hộp Tiếp nhận sửa / BH`);
    await esc();
    await kb.press('Alt+z'); await w(800); await kb.press('Alt+z'); await w(800);
    ok(/Tiếp nhận/.test(await txt('[data-modal]')) && (await pg.evaluate(() => location.hash)) === '#/', `${W}: Alt+Z hai lần mở hộp Tiếp nhận, hash về #/`);
    await esc();
    /* C1 · Đối tác › Khách */
    await pg.evaluate(() => { location.hash = '#/doi-tac'; }); await w(1500);
    const cs = await call('GET', 'sales/customers'), owe = cs.filter((c) => c.id !== 'walk' && c.type !== 'nv' && c.debt > 0);
    const tot = owe.reduce((a, c) => a + c.debt, 0);
    ok((await txt('[data-testid=kh-tot]')).includes(f(tot) + 'đ') && (await txt('[data-testid=kh-tot]')).includes(owe.length + ' khách'), `${W}: Tổng khách nợ = máy chủ (${f(tot)}đ · ${owe.length} khách)`);
    const sc = await pg.evaluate(() => { const l = document.querySelector('[data-testid=dt-list]'); return l.scrollHeight > l.clientHeight && document.documentElement.scrollHeight <= innerHeight + 1; });
    ok(sc && await inView('[data-testid=kh-tot]'), `${W}: danh sách khách cuộn trong cột, Tổng ở chân luôn thấy, trang không cuộn`);
    await pg.locator('[data-testid=dt-list]').evaluate((e) => { e.scrollTop = e.scrollHeight; }); await w(200);
    ok(await inView('[data-testid=kh-tot]'), `${W}: cuộn hết danh sách: Tổng vẫn ở chân`);
    ok(!(await pg.getByTestId('kh-ft').count()), `${W}: chưa lọc: không có "theo bộ lọc"`);
    await pg.fill('#dt-q', `Khách GY ${T}`); await w(600);
    const mine = owe.filter((c) => c.name.startsWith(`Khách GY ${T}`)).reduce((a, c) => a + c.debt, 0);
    ok((await txt('[data-testid=kh-ft]')).includes(f(mine) + 'đ') && mine === 1000000, `${W}: tìm → "theo bộ lọc" ${f(mine)}đ, Tổng giữ nguyên`);
    ok(await noX('[data-testid=dt]') && await oneLine('[data-testid=dt]'), `${W}: Khách không tràn, số không ngắt dòng`);
    await shot('kh');
    await pg.fill('#dt-q', ''); await w(300);
    if (W < 1024) { await pg.locator('[data-cid]').first().click(); await w(800); ok(await pg.getByTestId('dt-det').isVisible() && !(await pg.getByTestId('kh-tot').isVisible()), `${W}: điện thoại: hồ sơ toàn màn`); await kb.press('Escape'); await w(500); }
    else { await pg.locator('[data-cid]').first().click(); await w(800); ok(await pg.getByTestId('dt-det').isVisible() && await inView('[data-testid=kh-tot]'), `${W}: hồ sơ bên phải, Tổng vẫn ở chân cột trái`); }
    /* C1 · Đối tác › NCC */
    await pg.locator('[data-tab=ncc]').click(); await w(1500);
    ok(await inView('[data-testid=sup-tot]') && await pg.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), `${W}: NCC: Tổng nợ NCC đứng yên ở chân, trang không cuộn`);
    ok(await noX('[data-testid=dt]'), `${W}: NCC không tràn`);
    await shot('ncc');
    /* C2 · Báo cáo: kỳ năm */
    await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await w(1800);
    await (W < 640 ? pg.selectOption('#rp-kys', 'nn') : pg.click('[data-testid=rp-ky] [data-v=nn]')); /* R3: điện thoại = ô chọn */ await w(1500);
    const Y = new Date().getFullYear();
    ok(await pg.locator('[data-bar]').count() === 12 && (await txt('[data-testid=rp-kyl]')).includes(`Năm ${Y} (01/01/${Y} – 31/12/${Y})`) && /12 tháng/.test(await txt('[data-testid=rp-kyl]')), `${W}: Năm nay dương lịch: 12 cột, kỳ 01/01 – 31/12/${Y}`);
    ok((await txt('[data-testid=rp-tb] th')) === 'Tháng' && /^Th\.\d+/.test(await txt('[data-testid=rp-tb] tbody td')), `${W}: bảng Theo tháng, nhãn Th.N`);
    await pg.click('[data-testid=rp-lich] [data-v=al]'); await w(1500);
    const nb = await pg.locator('[data-bar]').count();
    ok((nb === 12 || nb === 13) && /Năm \S+ \S+ \d{4} \(\d\d\/\d\d\/\d{4} – \d\d\/\d\d\/\d{4}\)/.test(await txt('[data-testid=rp-kyl]')) && /Th\.\d+N? ÂL/.test(await txt('[data-testid=rp-tb] tbody td')), `${W}: Âm lịch: ${nb} cột tháng âm, tên năm can chi`);
    ok((await txt('[data-testid=rp-sum]')).includes(await txt('[data-card=dt] .text-\\[18px\\]')), `${W}: năm âm lịch: Cộng = thẻ doanh thu`);
    ok(await noX('[data-testid=rp]') && await oneLine('[data-testid=rp]'), `${W}: kỳ năm không tràn`);
    await shot('nam');
    await (W < 640 ? pg.selectOption('#rp-kys', 'hn') : pg.click('[data-testid=rp-ky] [data-v=hn]')); await w(1200);
    /* C2 · chia theo khách */
    await (W < 640 ? pg.selectOption('#rp-bys', 'khach') : pg.click('[data-testid=rp-by] [data-v=khach]')); await w(1500);
    const sk = await call('GET', `reports/sales?from=${iso0}&to=${iso0}&by=khach`);
    ok((await txt('[data-testid=rp-sum]')).includes(f(sk.cards.dt)) && await pg.locator('[data-testid=rp-tb] tr[data-row]').count() === sk.rows.length, `${W}: Khách hàng: ${sk.rows.length} dòng, Cộng = thẻ ${f(sk.cards.dt)}`);
    ok(await pg.locator('[data-testid=rp-tb] tr[data-row="Khách mua nhanh"]').count() === 1, `${W}: khách mua nhanh gộp 1 dòng`);
    await pg.fill('#rp-kq', `0977${String(T).padStart(5, '0')}`); await w(400);
    ok(await pg.locator('[data-testid=rp-tb] tr[data-row]').count() === 1 && /đang lọc/.test(await txt('[data-testid=rp-sum]')) && (await txt('[data-testid=rp-sum]')).includes(f(72000)), `${W}: tìm SĐT → 1 khách, Cộng "đang lọc" 72.000`);
    await pg.fill('#rp-kq', ''); await pg.click('[data-testid=rp-g] [data-v="Thầu"]'); await w(400);
    const th = sk.rows.filter((r) => r.grp === 'Thầu');
    ok(await pg.locator('[data-testid=rp-tb] tr[data-row]').count() === th.length, `${W}: lọc nhóm Thầu → ${th.length} khách`);
    await pg.click('[data-testid=rp-g] [data-v=""]'); await w(300);
    await (W < 640 ? pg.selectOption('#rp-bys', 'nhomk') : pg.click('[data-testid=rp-by] [data-v=nhomk]')); await w(1500);
    ok((await txt('[data-testid=rp-tb] th')) === 'Nhóm khách' && (await txt('[data-testid=rp-sum]')).includes(f(sk.cards.dt)), `${W}: Nhóm khách: Cộng = thẻ`);
    await pg.locator('[data-testid=rp-tb] tr[data-row="Thầu"] td').first().click(); await w(1500);
    ok((W < 640 ? await pg.inputValue('#rp-bys') === 'khach' : await pg.locator('[data-testid=rp-by] [data-v=khach][aria-checked=true]').count() === 1) && await pg.locator('[data-testid=rp-g] [data-v="Thầu"][aria-checked=true]').count() === 1, `${W}: bấm nhóm Thầu → bảng khách lọc Thầu`);
    ok(await noX('[data-testid=rp]') && await oneLine('[data-testid=rp]'), `${W}: chia theo khách không tràn`);
    await shot('khach');
    await pg.locator(`[data-testid=rp-tb] tr[data-row="Thầu GY ${T}"] td`).first().click(); await w(1800); /* bảng rộng cuộn ngang: bấm ô tên như người dùng */
    ok(new RegExp(`Thầu GY ${T}`).test(await txt('[data-testid=dt-det] h2')), `${W}: bấm khách → hồ sơ Đối tác`);
    await pg.evaluate(() => { location.hash = '#/bao-cao'; }); await w(1800);
    /* C2 · tab Mua hàng */
    await pg.click('[data-tab=mua]'); await w(1800);
    const bu = await call('GET', `reports/buy?from=${iso0}&to=${iso0}`);
    ok((await txt('[data-card=mua] .text-\\[18px\\]')) === f(bu.cards.mua) && (await txt('[data-card=mno] .text-\\[18px\\]')) === f(bu.cards.no) && bu.cards.mua >= 75000, `${W}: Mua hàng: thẻ = máy chủ (mua ${f(bu.cards.mua)})`);
    ok(W >= 640 || (await txt('[data-tab=mua]')) === 'Mua', `${W}: nhãn tab ${W >= 640 ? 'Mua hàng' : '"Mua"'}`);
    await pg.fill('#rp-mq', `NCC GY ${T}`); await w(400);
    ok(await pg.locator('[data-testid=rp-mtb] tr[data-row]').count() === 1 && /đang lọc/.test(await txt('[data-testid=rp-msum]')) && (await txt('[data-testid=rp-msum]')).includes(f(75000)), `${W}: tìm NCC → 1 dòng 75.000, Cộng "đang lọc"`);
    await pg.fill('#rp-mq', ''); await pg.click('[data-testid=rp-mby] [data-v=nhom]'); await w(1500);
    ok(!(await pg.locator('#rp-mq').count()) && (await txt('[data-testid=rp-msum]')).includes(f(bu.cards.mua)), `${W}: Nhóm hàng: không ô tìm, Cộng = thẻ Tổng mua`);
    ok(await noX('[data-testid=rp]') && await oneLine('[data-testid=rp]'), `${W}: Mua hàng không tràn`);
    await shot('mua');
    await pg.getByTestId('rp-xls').click(); await w(1500);
    ok(/Đã xuất/.test((await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ')), `${W}: Xuất Excel tab Mua hàng`);
    /* C3 · bảo hành từng dòng giỏ */
    const pid = PW[W];
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1500); await esc();
    const add = async () => { if (W < 1024 && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).first().click(); await w(); } await pg.locator('#q').click(); await pg.fill('#q', `GYW-${T}-${W}`); await w(700); await kb.press('Enter'); await w(800); await esc(); };
    const cartOpen = async () => { if (W < 1024 && !(await pg.locator('#cart-lines').isVisible())) { await pg.getByLabel('Xem giỏ').first().click(); await w(); } };
    const tag = async () => { await cartOpen(); return txt('#cart-lines [data-testid=bh-tag]'); };
    await add();
    ok((await tag()) === 'BH 6 tháng', `${W}: dòng giỏ: nhãn BH 6 tháng (theo hàng)`);
    await cartOpen(); await pg.locator('#cart-lines [data-testid=bh-tag]').click(); await w(500);
    ok(/Ghi chú · bảo hành/.test(await txt('[data-modal]')) && (await pg.inputValue('#ln-w')) === '6 tháng' && await pg.getByTestId('ln-def').isVisible(), `${W}: bấm nhãn → hộp Ghi chú · bảo hành, sẵn 6 tháng, Chủ có "Đặt làm mặc định"`);
    ok(await noX('[data-modal]') && await oneLine('[data-modal]'), `${W}: hộp bảo hành không tràn`);
    await shot('bh');
    await pg.selectOption('#ln-w', 'x'); await w(200); await pg.fill('#ln-wx', 'abc'); await pg.locator('[data-modal] [data-save]').click(); await w(300);
    ok(/Không hiểu/.test(await txt('[data-modal] [role=alert]')) && await pg.locator('[data-modal]').count() === 1, `${W}: số khác gõ sai → báo lỗi, không đóng`);
    await pg.fill('#ln-wx', '18'); await pg.locator('[data-modal] [data-save]').click(); await w(500);
    ok((await tag()) === 'BH 18 tháng · lần này', `${W}: chỉ lần này 18 → nhãn "BH 18 tháng · lần này"`);
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(); await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(800);
    const hd = /HĐ (\S+),/.exec(await txt('[data-testid=rcp-saved]'))?.[1];
    const lk = await call('GET', 'svc/look?q=' + hd);
    ok(lk.some((x) => x.hd === hd && x.wty === '18 tháng'), `${W}: HĐ ${hd} chốt bảo hành 18 tháng (tra cứu Dịch vụ)`);
    const p0 = (await call('GET', 'catalog/products')).find?.((x) => x.id === pid);
    ok(!p0 || p0.warranty === '6 tháng', `${W}: chỉ lần này: hàng vẫn 6 tháng`);
    await esc(); await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w(600); await esc();
    await add();
    await cartOpen(); await pg.locator('#cart-lines [data-testid=bh-tag]').click(); await w(500);
    await pg.selectOption('#ln-w', '24 tháng'); await pg.getByTestId('ln-def').locator('input').check(); await pg.locator('[data-modal] [data-save]').click(); await w(1200);
    const p1 = (await call('GET', 'catalog/products')).find?.((x) => x.id === pid);
    ok((await tag()) === 'BH 24 tháng' && (!p1 || (p1.warranty === '24 tháng' && p1.warrantyOwn)), `${W}: đặt làm mặc định 24 tháng → hàng đổi, nhãn không có "lần này"`);
    await cartOpen(); await pg.locator('#cart-lines [data-testid=bh-tag]').click(); await w(400); await pg.selectOption('#ln-w', 'Không'); await pg.locator('[data-modal] [data-save]').click(); await w(400);
    await cartOpen(); ok(!(await pg.locator('#cart-lines [data-testid=bh-tag]').count()), `${W}: chỉ lần này Không → hết nhãn BH`);
    /* C4 · phiếu giao: Khách tự lấy / Huỷ đơn */
    const X = SH[W], stO = async (no) => (await call('GET', 'sales/ships?days=1')).ships.find((x) => x.no === no);
    const openPg = async (no) => { await esc();
      if (!(await pg.evaluate(() => location.hash.startsWith('#/giao-nhan')))) { await pg.evaluate((no) => { location.hash = '#/giao-nhan?pg=' + no; }, no); await w(1800); return; }
      await pg.waitForTimeout(600); const c = pg.locator(`[data-pg="${no}"]`);
      if (!(await c.isVisible())) { await pg.click('[data-tab=cho]').catch(() => {}); await pg.click('[data-tab=dang]').catch(() => {}); await w(300); if (!(await c.isVisible())) await pg.click('[data-tab=cho]').catch(() => {}); }
      await c.click(); await w(600); };
    await openPg(X.a.ship);
    await pg.getByTestId('pg-more').click(); await w(200); ok(await pg.locator('#pg-tl').isVisible() && await pg.locator('#pg-huy').isVisible(), `${W}: phiếu Chờ giao có Khách tự lấy + Huỷ đơn`);
    await pg.click('#pg-tl'); await w(500);
    ok((await txt('[data-testid=gy-need]')) === f(20000) + 'đ' && /Gỡ phí giao 30\.000đ/.test(await txt('[data-modal]:last-of-type')), `${W}: khách tự lấy: còn phải trả 20.000 = COD 50.000 − phí 30.000`);
    ok(await noX('[data-modal]') && await oneLine('[data-modal]'), `${W}: hộp Khách tự lấy không tràn`);
    await shot('tl');
    await pg.locator('[data-testid=gy-pay] [data-v=ck]').check(); await pg.click('#gy-ok'); await w(1500);
    ok((await stO(X.a.ship)).st === 'tl', `${W}: → Xong · khách tự lấy (máy chủ)`);
    await openPg(X.b.ship); await pg.getByTestId('pg-more').click(); await w(200); await pg.click('#pg-tl'); await w(500);
    ok(/hoàn lại 30\.000đ/.test(await txt('[data-testid=gy-refund]')), `${W}: khách đã trả cả phí giao → nhắc hoàn 30.000`);
    await pg.click('#gy-ok'); await w(1500);
    const k0 = await stk();
    await openPg(X.c.ship); await pg.getByTestId('pg-more').click(); await w(200); await pg.click('#pg-huy'); await w(500);
    ok(/Hoàn tiền khách đã trả 28\.000đ/.test(await txt('[data-testid=gy-refund]')), `${W}: huỷ đơn: hoàn 28.000 khách đã trả`);
    await pg.click('#gy-ok'); await w(400);
    ok(/lý do/.test(await txt('[data-testid=gy-err]')), `${W}: huỷ đơn thiếu lý do → báo lỗi`);
    await pg.fill('#gy-why', 'khách đổi ý'); await pg.click('#gy-ok'); await w(1500);
    ok((await stO(X.c.ship)).st === 'huy' && (k0 == null || (await stk()) === k0 + 2), `${W}: → Đã huỷ, hàng về kho (+2)`);
    await esc(); await pg.click('[data-testid=gn-xf] [data-v=huy]').catch(async () => { await pg.click('[data-tab=xong]'); await w(300); await pg.click('[data-testid=gn-xf] [data-v=huy]'); }); await w(400);
    if (W < 1024 && !(await pg.locator('[data-col=xong]').isVisible())) { await pg.click('[data-tab=xong]'); await w(300); }
    ok(await pg.locator(`[data-col=xong] [data-pg="${X.c.ship}"]`).count() === 1 && !(await pg.locator(`[data-col=xong] [data-pg="${X.a.ship}"]`).count()) && /Đã huỷ/.test(await txt(`[data-pg="${X.c.ship}"] [data-st]`)), `${W}: cột Xong lọc Đã huỷ`);
    await pg.click('[data-testid=gn-xf] [data-v=tl]'); await w(300);
    ok(await pg.locator(`[data-col=xong] [data-pg="${X.a.ship}"]`).count() === 1 && /Khách tự lấy/.test(await txt(`[data-pg="${X.a.ship}"] [data-st]`)), `${W}: cột Xong lọc Khách tự lấy`);
    ok(await noX('main') && await oneLine('main'), `${W}: Giao nhận không tràn`);
    await shot('gn');
    await pg.click('[data-testid=gn-xf] [data-v=""]');
    await call('POST', 'sales/ships', { no: X.d.ship, do: 'start', drv: (await call('GET', 'sales/ships?days=1')).drivers.find((d) => d.kind === 'nv').id });
    await esc(); await pg.reload(); await w(2000); await openPg(X.d.ship); /* trang tự tải lại 15 giây: tải ngay */
    await pg.getByTestId('pg-more').click(); await w(200); ok(!(await pg.locator('#pg-tl, #pg-huy').count()) && await pg.locator('#pg-fail').count() === 1, `${W}: Đang giao: không có Khách tự lấy / Huỷ đơn`);
    await esc();
    if (W === 1440) {
      const n0 = await ship('nv', { cash: 28000, cod: 50000 });
      await ctx.close(); ctx = await br.newContext({ viewport: { width: W, height: H } }); pg = await ctx.newPage(); kb = pg.keyboard; pg.on('pageerror', (e) => errs.push(e.message));
      await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
      await pg.locator('[role=option]', { hasText: 'Lan' }).click(); await kb.type('204816', { delay: 20 });
      await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
      await pg.evaluate((no) => { location.hash = '#/giao-nhan?pg=' + no; }, n0.ship); await w(1800);
      await pg.getByTestId('pg-more').click(); await w(200); await pg.click('#pg-huy'); await w(400);
      ok(/cần PIN Chủ/.test(await txt('[data-modal]:last-of-type')), `${W}: nhân viên: hộp huỷ đơn ghi cần PIN Chủ / Người nhà`);
      await pg.fill('#gy-why', 'khách đổi ý'); await pg.click('#gy-ok'); await w(1200);
      ok(await pg.locator('#pin-in').isVisible(), `${W}: nhân viên huỷ đơn → hộp PIN`);
      const chuR = pg.locator('[data-modal] [role=radio]', { hasText: 'Chủ' }); if (await chuR.count()) await chuR.first().click();
      await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(1800);
      ok((await (await call('GET', 'sales/ships?days=1')).ships.find((x) => x.no === n0.ship)).st === 'huy', `${W}: PIN Chủ → đã huỷ`);
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n').slice(0, 12).join(' | ')}`); await (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/gy1-${W}-err.png`, fullPage: true }) : null); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `gy1-real: ${fail} FAIL` : 'gy1-real: ALL PASS');
process.exit(fail ? 1 : 0);
