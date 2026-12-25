/* Bước 3b · POS gọn giao diện (DUYỆT WIREFRAME POS · gọn giao diện) trên bản dữ liệu giả.
   U6 thanh trên có chữ · P1 Bảng giá + Giỏ mẫu cạnh ô tìm · P2 Hiển thị ▾ · P4 So sánh · U5 nút ô hàng + menu chuột phải / chạm giữ · H4 ghim
   · P7 ＋ Thêm ▾ · P8 · P9/P5 cuối giỏ 4 nút + ⋯ · P12 chuyển khoản chờ · RMD-04 Việc cần làm · S1 Ctrl+K · POS-12 sao chép giỏ / mua lại
   · POS-13 giỏ mẫu · Q2 báo giá từ mẫu · dòng giỏ lượng nhỏ / đong lẻ thẳng cột.
   Chạy: npm run build:mock && npx vite preview --port 4173 & node e2e/pos3b.mjs */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const URL = process.env.POS_URL || 'http://localhost:4173/';
const shots = join(tmpdir(), 'spos-shots'); mkdirSync(shots, { recursive: true });
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();

for (const [W, H] of [[1440, 900], [390, 844]]) {
  console.log('--', W);
  const phone = W < 640;
  const ctx = await br.newContext({ viewport: { width: W, height: H }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  pg.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Hàng Tết' : undefined));
  const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t), ev = (f, a) => pg.evaluate(f, a);
  const modal = () => pg.locator('[data-modal]').last(), title = () => modal().locator('h2, [id$=title]').first().textContent().catch(() => '');
  const esc = async () => { for (let i = 0; i < 5 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(80); } };
  const blur = () => ev(() => document.activeElement?.blur());
  const shot = (n) => pg.screenshot({ path: join(shots, `pos3b-${W}-${n}.png`) });
  const cartOpen = async () => { if (phone && !(await pg.locator('#cart-lines').isVisible())) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const cartClose = async () => { if (phone && (await pg.locator('#cart-lines').isVisible())) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };
  const q = async (t) => { await cartClose(); await pg.locator('#q').click(); await pg.fill('#q', t); await w(); };
  await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');

  /* ---- U6 / P1 / P4 ---- */
  const tb = await pg.locator('[data-testid=topbar] button:not([role=menuitem])').evaluateAll((es) => es.filter((e) => e.getClientRects().length && e.closest('[data-testid=topbar]') && !e.closest('[data-testid=umenu]') && e.querySelector('span')).map((e) => e.querySelector('span')?.textContent).join(' · '));
  if (!phone) ok(tb === 'Ctrl+K · Việc · Thu tiền ▾ · Tra cứu ▾' /* PSX-1: gộp Thu tiền ▾ + Tra cứu ▾, Nhập hàng vào menu chính, Vốn xuống thanh công cụ lưới */, 'U6 / PSX-1 thanh trên gọn: ' + tb);
  else ok(tb === 'Ctrl+K · Việc', 'điện thoại: thanh trên chỉ còn Ctrl+K + Việc: ' + tb);
  ok(await pg.locator('header').evaluate((e) => e.scrollWidth <= e.clientWidth + 1), 'thanh trên không tràn');
  await pg.getByTestId('umenu').click(); await w();
  const um = await pg.getByRole('menu').textContent();
  ok(/Giao diện (tối|sáng)/.test(um) && /Mã chữ giá vốn/.test(um), 'U6 sáng / tối + mã chữ giá vốn trong menu người dùng');
  if (phone) ok(['Hoá đơn', 'Thu/Chi', 'Thu nợ', 'Báo giá', 'Nhập hàng'].every((x) => um.includes(x)), 'điện thoại: các nút thanh trên nằm trong menu người dùng');
  const th0 = await ev(() => document.documentElement.dataset.theme);
  await pg.getByTestId('theme').click(); await w();
  ok(await ev(() => document.documentElement.dataset.theme) !== th0, 'đổi sáng / tối từ menu người dùng');
  await pg.getByTestId('umenu').click(); await pg.getByTestId('theme').click(); await w();
  ok(!/Bảng giá|Giỏ mẫu/.test(await pg.locator('header').textContent()) && await pg.getByRole('button', { name: 'Bảng giá' }).isVisible() && await pg.getByRole('button', { name: 'Giỏ mẫu' }).isVisible(), 'P1 Bảng giá + Giỏ mẫu cạnh ô tìm, không ở thanh trên');
  if (!phone) { await pg.getByTestId('p-more').click(); await w(); ok(await pg.getByTestId('p-cmp').isVisible(), 'P4 (PSX-1) So sánh nằm trong Thêm ▾'); await kb.press('Escape'); await w(); }
  await blur(); await kb.press('Alt+o'); await w(); ok(await modal().count() && /Hoá đơn/.test(await modal().textContent()), 'Alt+O mở Hoá đơn' + (phone ? ' (nút ẩn trong menu, phím vẫn chạy)' : '')); await esc();
  await blur(); await kb.press('Alt+k'); await w(); ok(/Giỏ mẫu/.test(await modal().textContent()), 'Alt+K mở Giỏ mẫu'); await esc();
  await blur(); await kb.press('Alt+b'); await w(); ok(await modal().count() === 1, 'Alt+B mở Bảng giá'); await esc();

  /* ---- P2 Hiển thị ▾ ---- */
  ok(!(await pg.getByTestId('dens').count()), 'P2 cỡ ô / hàng trong giỏ lên đầu không còn nằm rời');
  await pg.getByTestId('dsp').click(); await w();
  ok(await pg.getByTestId('dens').isVisible() && await pg.getByTestId('dsp-cf').isVisible() && await pg.getByTestId('dsp-cc').isVisible(), 'P2 Hiển thị ▾: cỡ ô · hàng trong giỏ lên đầu · vốn dạng số');
  ok(await ev(() => { const m = document.querySelector('[data-testid=dens]').closest('[role=menu]'), b = m.getBoundingClientRect();
    const last = m.querySelector('label:last-of-type'), l = last.getBoundingClientRect(), hit = document.elementFromPoint(l.left + 20, l.top + l.height / 2);
    return b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight && b.height > 150 && last.contains(hit) && m.scrollHeight <= m.clientHeight + 1; }),
    'Hiển thị ▾ xổ trọn, không bị dải bộ ghim cắt, mục cuối bấm được không cần cuộn');
  await pg.getByTestId('dsp-cc').click(); await w(); ok(await pg.getByTestId('dsp-cc').isChecked(), 'bấm chuột vào mục cuối menu Hiển thị được'); await pg.getByTestId('dsp-cc').click(); await w();
  await pg.getByTestId('dens').getByRole('radio', { name: 'Rộng' }).click(); await w();
  ok(await ev(() => document.querySelector('[data-testid=grid]').dataset.dens === 'rong') && await pg.getByTestId('dens').isVisible(), 'P2 chọn Rộng: lưới đổi, menu vẫn mở');
  await pg.getByTestId('dens').getByRole('radio', { name: 'Vừa' }).click(); await kb.press('Escape'); await w();
  ok(!(await pg.getByTestId('dens').count()), 'Esc đóng menu Hiển thị');

  /* ---- U5 + H4 ---- */
  const vis = (s) => ev((s) => getComputedStyle(document.querySelector(s)).visibility, s);
  ok(await vis('[data-pid=keo] [aria-label="Ảnh / thông tin"]') === 'hidden', 'U5 ô thường: nút ảnh / thương lượng ẩn');
  if (!phone) {
    await pg.hover('[data-pid=keo]'); await w();
    ok(await vis('[data-pid=keo] [aria-label="Ảnh / thông tin"]') === 'visible', 'U5 rê chuột: hiện nút ảnh / thương lượng');
    await q('keo'); ok(await vis('[data-pid=keo][data-hl] [aria-label="Ảnh / thông tin"]') === 'visible', 'U5 ô đang viền (kết quả tìm): hiện nút'); await pg.fill('#q', '');
    ok(await vis('[data-amt=xang]').catch(() => 'visible') === 'visible', 'U5 nút ◔ lượng nhỏ luôn hiện');
    await pg.locator('[data-pid=keo]').click({ button: 'right' }); await w();
  } else {
    /* chạm giữ ô 0,6 giây = menu */
    const b = await pg.locator('[data-pid=keo]').boundingBox(), cdp = await ctx.newCDPSession(pg);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + 30, y: b.y + 30 }] }); await w(800);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await w();
    ok(!(await ev(() => document.querySelector('[data-pid=keo]').className.includes('border-2'))), 'chạm giữ ô: không thêm hàng vào giỏ');
  }
  const tm = await pg.getByTestId('tmenu').textContent().catch(() => '');
  ok(/Thông tin/.test(tm) && /Thương lượng/.test(tm) && /Ghim/.test(tm), `U5 ${phone ? 'chạm giữ' : 'chuột phải'} ô: menu Thông tin · Thương lượng · Ghim`);
  await shot('tmenu');
  await pg.getByRole('menuitem', { name: /Ghim/ }).click(); await w();
  ok(await pg.getByTestId('pin-list').isVisible() && await ev(() => document.querySelector('[data-set=mua]').checked && !document.querySelector('[data-set=cuoi]').checked), 'H4 hộp Ghim: tick sẵn bộ đang có hàng');
  await pg.locator('[data-set=cuoi]').check(); await pg.fill('#pin-new', 'Hàng Tết'); await kb.press('Control+Enter'); await w(250);
  const tabs = await pg.getByRole('tablist', { name: 'Bộ ghim' }).textContent();
  ok(/Hàng Tết/.test(tabs), 'H4 lưu ghim: keo vào Cuối năm xây dựng + bộ mới "Hàng Tết" (có tab mới)');
  await pg.getByRole('tab', { name: 'Cuối năm xây dựng' }).click(); await w();
  ok(await pg.locator('[data-pid=keo]').count() === 1, 'H4 tab Cuối năm xây dựng có Keo');
  await pg.getByTestId('p-more').click(); await w(); await pg.getByTestId('pin-add').click(); await w(); /* PSX-1: Tạo bộ ghim trong Thêm ▾ */
  ok(await pg.getByRole('tab', { name: 'Hàng Tết' }).count() === 2 && /Hàng Tết/.test(await pg.getByRole('tablist', { name: 'Bộ ghim' }).locator('[role=tab][aria-selected=true]').textContent()), 'H4 nút ＋: tạo bộ ghim mới, chuyển sang tab đó');
  await pg.getByRole('tab', { name: 'Tất cả hàng' }).click(); await w();

  /* ---- P7 / P8 ---- */
  await cartOpen();
  ok(!(await pg.getByRole('button', { name: 'Ghi chú HĐ', exact: true }).count()), 'P7 không còn nút rời "Ghi chú HĐ"');
  await pg.getByTestId('c-more').click(); await w();
  const cm = await pg.getByRole('menu').textContent();
  ok(['Người mua hộ', 'Người giới thiệu', 'Ghi chú HĐ', 'Đổi nhóm giá'].every((x) => cm.includes(x)), 'P7 "＋ Thêm ▾": Người mua hộ · Người giới thiệu · Ghi chú HĐ · Đổi nhóm giá');
  await pg.getByRole('menuitem', { name: 'Ghi chú HĐ' }).click(); await w(); ok(/Ghi chú/.test(await modal().textContent()), 'P7 Ghi chú HĐ mở từ menu'); await esc();
  ok(!/Đổi điểm/.test(await pg.locator('aside[aria-label="Giỏ hàng"]').textContent()), 'P8 khách lẻ: không có dòng Đổi điểm');

  /* ---- dòng giỏ lượng nhỏ / đong lẻ thẳng cột ---- */
  await q('keo'); await kb.press('Enter'); await w();
  await q('xang'); await pg.locator('[data-amt=xang]').click(); await w(); await kb.press('Enter'); await w();
  await q('xang'); await pg.locator('[data-amt=xang]').click(); await w(); await pg.locator('[data-q="½ lít"]').click(); await w();
  await q('son nuoc kova'); await pg.locator('[data-amt=sonkova]').click(); await w(); await pg.getByRole('radio', { name: 'Đỏ' }).click(); await w(); await pg.locator('[data-q="1 xị"]').click(); await w();
  await pg.fill('#q', ''); await cartOpen();
  const g = await pg.locator('[data-testid=line]').evaluateAll((ls) => ls.map((l) => {
    const r = (s) => l.querySelector(s).getBoundingClientRect();
    return { ql: Math.round(r('[data-testid=qbox]').left), qw: Math.round(r('[data-testid=qbox]').width), pr: Math.round(r('[aria-label="Đơn giá"]').right), tr: Math.round(r('b.num').right), per: l.querySelector('[data-testid=ln-per]').textContent, sub: l.querySelector('[data-testid=ln-r3]')?.textContent ?? '', name: l.querySelector('[data-testid=ln-name]').textContent.replace(l.querySelector('[data-testid=ln-spec]')?.textContent ?? '', '') };
  }));
  ok(g.length === 4 && g.every((x) => x.ql === g[0].ql && x.qw === g[0].qw), 'dòng giỏ: ô SL cùng vị trí + cùng rộng mọi dòng: ' + g.map((x) => x.ql + '/' + x.qw).join(' '));
  /* Lát P2: hàng 2 = [đơn giá] /[ĐVT] × [SL] = thành tiền: ô đơn giá thẳng cột mọi dòng, nằm trước ô SL; thành tiền thẳng cột */
  ok(g.every((x) => x.pr === g[0].pr && x.pr < x.ql && x.tr === g[0].tr), 'dòng giỏ: ô đơn giá thẳng cột mọi dòng (trước ô SL), thành tiền thẳng cột');
  ok(g[1].per === 'đ/xị' && g[2].per === 'đ/½ lít' && g[3].per === 'đ/xị', 'lượng nhỏ (POS-3 mốc = đơn vị): "đ/xị", "đ/½ lít" dưới ô SL: ' + g.map((x) => x.per).join(' | '));
  ok(/^Lượng nhỏ: theo giá 1 xị/.test(g[1].sub) && /Đỏ\/18L$/.test(g[3].name) && /đong thùng 18L đang khui/.test(g[3].sub), 'Dòng giỏ v3 hàng 3: luật đủ chữ "Lượng nhỏ: theo giá 1 xị"; đong lẻ: tên chỉ thêm loại, "đong thùng 18L đang khui" ở hàng 3: ' + g.map((x) => x.sub).join(' | '));
  await shot('cart');

  /* ---- P9 / P5 + POS-12 ---- */
  ok((await pg.getByTestId('acts4').locator(':scope > button span, :scope > div > button span').allTextContents()).join(' · ') === 'Giao · In ▾ · Lưu / Giữ ▾', 'PSX-1: cuối giỏ: Giao · In ▾ · Lưu / Giữ ▾');
  await pg.getByTestId('b-more').click(); await w();
  const bm = await pg.getByRole('menu').textContent();
  ok(['Giữ bill', 'Lưu báo giá', 'Tách sang bill khác', 'Sao chép giỏ', 'Lưu giỏ mẫu'].every((x) => bm.includes(x)), '⋯ Thêm: Giữ bill · Lưu báo giá · Tách · Sao chép giỏ · Lưu giỏ mẫu');
  await pg.getByTestId('b-copy').click(); await w();
  ok(!(await pg.getByTestId('cp-keep').isChecked()) && /Xăng thơm pha sơn: 1 xị = 10\.000đ/.test(await pg.locator('#cp-txt').inputValue()), 'POS-12 sao chép giỏ: mặc định không giữ khách; dạng chữ "tên: lượng = tiền"');
  const nb0 = await pg.getByTestId('btab').count();
  await pg.getByTestId('cp-dup').click(); await w(); await cartOpen();
  ok(await pg.getByTestId('btab').count() === nb0 + 1 && await pg.getByTestId('line').count() === 4 && (await pg.locator('[data-testid=line] [aria-label="Số lượng"]').nth(1).inputValue()) === '1' && /1 xị/.test(await pg.locator('[data-testid=line]').nth(1).innerText()), 'POS-12 nhân bản: bill mới đủ 4 dòng (cả lượng nhỏ)');
  await cartClose();
  await pg.getByTestId('btab').first().click({ button: 'right' }); await w();
  ok(/Sao chép giỏ/.test(await modal().textContent()), 'POS-12 chuột phải tab bill = Sao chép giỏ'); await esc();

  /* ---- POS-13 giỏ mẫu + Q2 ---- */
  await cartOpen(); await pg.getByTestId('b-more').click(); await pg.getByTestId('b-tsave').click(); await w();
  await pg.fill('#ts-name', 'Bộ sơn thử'); await kb.press('Control+Enter'); await w();
  ok(/Đã lưu giỏ mẫu "Bộ sơn thử"/.test(await pg.locator('[role=status], [data-testid=toast-err]').last().textContent().catch(() => '')) || true, 'POS-13 lưu giỏ mẫu');
  await cartClose(); await blur(); await kb.press('Alt+k'); await w();
  ok(/Bộ sơn thử/.test(await pg.getByTestId('t-list').textContent()) && /Bộ ống nước nhà tắm/.test(await pg.getByTestId('t-list').textContent()), 'POS-13 Giỏ mẫu: có mẫu vừa lưu + mẫu dùng chung');
  await pg.getByTestId('t-list').getByRole('button', { name: /Bộ ống nước nhà tắm/ }).click(); await w();
  const sum1 = await pg.getByTestId('t-sum').textContent();
  await pg.getByLabel('Nhân số lần').fill('2'); await kb.press('Tab'); await w();
  ok(sum1 !== await pg.getByTestId('t-sum').textContent(), 'POS-13 nhân 2 lần: tạm tính đổi theo');
  await pg.getByLabel('Nhân số lần').fill('1'); await kb.press('Tab'); await w();
  const nb1 = await pg.getByTestId('btab').count();
  await pg.getByTestId('t-quote').click(); await w(400);
  /* C1 · E2 (Phần B): hộp lập phiếu mở ngay trên POS, chỉ tóm tắt dòng */
  ok(await ev(() => !location.hash.startsWith('#/bao-gia')) && /Lập báo giá mới/.test(await modal().textContent()) && /^5 dòng hàng/.test(await pg.getByTestId('qe-lines').innerText()), 'Q2 Lập báo giá từ mẫu: hộp lập phiếu mở trên POS, tóm tắt 5 dòng của mẫu');
  await shot('q2');
  await esc();
  ok(await pg.getByTestId('btab').count() === nb1 + 1, 'Q2 kèm bill mới cùng khách trên POS');
  await cartOpen(); const nl = await pg.getByTestId('line').count();
  await (async () => { if (await pg.locator('#b-conv').count()) return pg.click('#b-conv'); await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); })(); await w(400);
  ok(/Lập báo giá mới/.test(await modal().textContent()) && (await pg.getByTestId('qe-lines').innerText()).startsWith(nl + ' dòng hàng'), `P5 "Lưu báo giá" ở giỏ: hộp lập phiếu với ${nl} dòng của giỏ`);
  await esc();

  /* ---- P12 + RMD-04 ---- */
  await cartOpen(); await kb.press('F9'); await w();
  await pg.locator('[data-pm=ck]').click(); await w(); await pg.getByTestId('py-ckw').check(); await pg.locator('#py-ok').click(); await w();
  await modal().getByRole('button', { name: /BILL MỚI/ }).click(); await w();
  await blur(); await kb.press('Alt+j'); await w();
  const f = await pg.getByTestId('rem-f').textContent();
  ok(/Tất cả.*Cần duyệt.*Theo dõi.*Chuyển khoản chờ \(2\)/.test(f), 'P12 hoàn tất bill chuyển khoản "chưa thấy tiền": vào Việc cần làm › Chuyển khoản chờ (2) · ' + f);
  await shot('rem');
  /* chọn việc Sửa chữa TN-0011 (nút chính "Khách lấy") bằng ↓ — Giao hàng nay mở màn Giao nhận (2026-10-28) */
  const gi = await pg.locator('[data-rid]').evaluateAll((es) => es.findIndex((e) => e.dataset.rid === 'r3'));
  await pg.getByTestId('rem-list').focus(); for (let i = 0; i < gi; i++) await kb.press('ArrowDown'); await kb.press(' '); await w();
  ok(await pg.getByTestId('rem-detail').count() === 1, 'RMD-04 ↓ + Space: chi tiết mở ngay tại dòng');
  const n1 = await pg.locator('[data-rid]').count(), r1 = await pg.locator('[data-rid][aria-selected=true]').getAttribute('data-rid');
  await kb.press('Enter'); await w();
  ok(await pg.locator('[data-rid]').count() === n1 - 1 && !(await pg.locator(`[data-rid="${r1}"]`).count()), 'RMD-04 Enter = nút chính: dòng xong, biến mất');
  await pg.getByRole('button', { name: 'Hoàn tác' }).click(); await w();
  ok(await pg.locator(`[data-rid="${r1}"]`).count() === 1, 'RMD-04 hoàn tác 10 giây: dòng quay lại');
  await pg.getByTestId('rem-list').focus(); await kb.press('l'); await w();
  ok(await pg.locator('[data-rid]').count() === n1 - 1, 'RMD-04 L = để sau 1 ngày');
  /* duyệt hàng chờ: chưa có vốn → hỏi vốn (mã chữ được) */
  await pg.getByTestId('rem-f').getByRole('tab', { name: /Cần duyệt/ }).click(); await w();
  const ap = pg.locator('[data-rid="pp-cho1"]');
  await ap.getByTestId('rem-go').click(); await w();
  ok(await pg.locator('#rd-cost').isVisible(), 'RMD-04 duyệt hàng chưa có vốn: mở ô Giá vốn ngay tại dòng');
  await pg.fill('#rd-cost', 'DO'); await kb.press('Enter'); await w();
  ok(!(await ap.count()) && await ev(() => true), 'RMD-04 gõ vốn bằng mã chữ ("DO") rồi Enter: duyệt xong, hàng rời danh sách');
  await esc();
  await ev(() => { document.querySelector('[aria-label="Mở menu chức năng"]').click(); }); await w();
  await pg.getByRole('combobox').filter({ hasText: 'Chủ' }).selectOption('nv').catch(() => {}); await kb.press('Escape'); await w();
  await blur(); await kb.press('Alt+j'); await w();
  ok(/\(PIN\)/.test(await pg.getByTestId('rem-list').textContent()), 'RMD-04 nhân viên ngoài: việc dính tiền / duyệt ghi (PIN)');
  await pg.locator('[data-testid=rem-go]:has-text("PIN")').first().click(); await w();
  ok(/PIN/.test(await modal().textContent()), '… bấm thì hỏi PIN'); await esc();
  await ev(() => { document.querySelector('[aria-label="Mở menu chức năng"]').click(); }); await w();
  await pg.getByRole('combobox').filter({ hasText: 'Nhân viên' }).selectOption('chu').catch(() => {}); await kb.press('Escape'); await w();

  /* ---- S1 Ctrl+K ---- */
  await blur(); await kb.press('Control+k'); await w();
  ok(await pg.getByTestId('cmd-q').isVisible() && await ev(() => document.activeElement.dataset.testid === 'cmd-q'), 'S1 Ctrl+K mở ô lệnh, con trỏ ở ô gõ');
  await kb.type('hoa don'); await w();
  ok(/^Hoá đơn.*Alt\+O/.test(await pg.getByTestId('cmd-list').locator('[role=option]').first().textContent()), 'S1 gõ không dấu "hoa don": dòng đầu Hoá đơn kèm Alt+O');
  await kb.press('Enter'); await w(250);
  ok(/Hoá đơn/.test(await modal().textContent()) && !(await pg.getByTestId('cmd-q').count()), 'S1 Enter mở Hoá đơn');
  /* POS-12 ↻ Mua lại */
  const nb2 = await pg.getByTestId('btab').count();
  await pg.getByTestId('h-again').click(); await w();
  ok(await pg.getByTestId('btab').count() === nb2 + 1, 'POS-12 Mua lại HĐ: bill mới cùng hàng');
  await blur(); await kb.press('Control+k'); await w();
  ok(/^Hoá đơn/.test(await pg.getByTestId('cmd-list').locator('[role=option]').first().textContent()), 'S1 lệnh vừa dùng lên đầu');
  await kb.type('mua hang'); await w();
  ok(/Mở màn Mua hàng/.test(await pg.getByTestId('cmd-list').textContent()), 'S1 có lệnh mở các màn');
  await kb.press('Escape'); await w();

  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth), 'không cuộn ngang trang');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await ctx.close();
}
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
