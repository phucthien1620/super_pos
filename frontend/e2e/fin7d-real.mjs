/* Bước 7d · MÁY CHỦ THẬT (người dùng "đồng ý G1–G8", 2026-10-12): hai máy (2 trình duyệt riêng) — Lan (nhân viên) · Chủ.
   G7 bill đang mở lưu máy chủ theo máy, tải lại tự khôi phục → P12 CK chờ: Lan bán, chỉ Chủ thấy + đối soát, tiền vào ngân hàng
   → P11 phiếu chi: Lan cần PIN, số PC dùng chung dãy (G1) → G4 cắt lẻ: máy khác vừa cắt đoạn → máy chủ từ chối, POS nạp đoạn mới, chọn lại
   → G6 phiếu báo kho: Lan gửi, Chủ duyệt → tồn mới = số đếm + biến động. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), errs = [];
const { call } = await asUser('Chủ');
const cash = () => call('GET', 'cash'), cutOf = async () => (await call('GET', 'catalog')).products.find((p) => p.id === 'day').cut;
const stock = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id).stock;

/* hàng cắt lẻ: tồn 250,5 m = 2 cuộn 100 m + đoạn lẻ đầu kỳ 50,5 m (G5) */
await call('POST', 'catalog/products', { id: 'day', code: 'DAY-25', name: 'Dây điện 2.5', cat: 'dn-van', base: 10000, floor: 0, units: [{ n: 'm', f: 1 }], saleUnit: 'm', buyUnit: 'm',
  warranty: 'Không', gp: {}, cut: { roll: 100, keep: 1 } });
await call('POST', 'inventory/adjust', { why: 'Tồn đầu (e2e 7d)', lines: [{ pid: 'day', v: 250.5 }] });

async function open(who) {
  const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  pg.on('pageerror', (e) => errs.push(who + ': ' + e.message));
  pg.w = (t = 150) => pg.waitForTimeout(t);
  pg.login = async () => { await pg.locator('[role=option]', { hasText: who }).click(); await pg.keyboard.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.w(600); };
  pg.esc = async () => { while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await pg.w(); } };
  pg.pin = async () => { await pg.waitForSelector('#pin-in'); await pg.getByRole('radio', { name: 'Chủ' }).click().catch(() => {}); await pg.fill('#pin-in', '204816'); await pg.keyboard.press('Enter'); await pg.w(600); };
  pg.reload2 = async () => { await pg.reload(); await pg.w(1500); if (await pg.locator('[data-testid=login]').count()) await pg.login(); await pg.waitForSelector('[data-pid]'); await pg.w(400); };
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await pg.login(); await pg.waitForSelector('[data-pid]'); await pg.esc();
  return pg;
}
const lan = await open('Lan'), chu = await open('Chủ');
/* lưới hàng có thể đang lọc / ẩn (bộ chạy trước đổi thiết lập): tìm tên rồi chọn */
const day = async () => { await lan.fill('#q', 'Dây điện 2.5'); await lan.w(300); await lan.locator('[data-pid=day]').first().click(); await lan.w(); };
const toast = (pg) => pg.locator('[role=status], [data-testid=toast-err]').last().innerText();

/* 1 · G7: bill đang mở lưu máy chủ (~1 giây sau khi sửa) → tải lại trang: máy này tự khôi phục */
await lan.locator('[data-pid=keo]').click(); await lan.w(1800);
let drs = await call('GET', 'drafts'); /* nháp lưu ~1 giây sau lần sửa cuối; máy chạy nặng thì chờ thêm (tối đa 6 giây) */
for (let i = 0; i < 6 && !drs.some((d) => d.kind === 'pos'); i++) { await lan.w(1000); drs = await call('GET', 'drafts'); }
ok(drs.some((d) => d.kind === 'pos' && d.title === '1 bill đang mở'), 'máy chủ có nháp bill đang mở của máy Lan');
await lan.reload2(); await lan.w(400);
ok((await lan.locator('[data-testid=line]').count()) === 1, 'tải lại trang: giỏ Lan còn dòng Keo (khôi phục từ máy chủ)');
await lan.esc();
ok(!(await chu.locator('[data-testid=line]').count()), 'máy Chủ không nhận bill của máy Lan (nháp bill theo máy)');

const b0 = (await cash()).bal; /* các bộ chạy trước đã có phiếu: so chênh lệch */

/* 2 · P12: Lan bán CK "chưa thấy tiền về" → chỉ Chủ thấy trong Việc cần làm → Đã nhận tiền → vào ngân hàng */
await lan.keyboard.press('F9'); await lan.waitForSelector('#py-ok'); await lan.w();
await lan.keyboard.press('Alt+2'); await lan.w();
await lan.locator('label[title^="P12"] input').check();
await lan.locator('#py-ok').click(); await lan.waitForSelector('[data-testid=rcp-saved]'); await lan.w(400);
await lan.getByRole('button', { name: /BILL MỚI/ }).click(); await lan.w();
let c = await cash();
const ck = c.ck[0]?.amt;
ok(c.ck.length === 1 && ck > 0 && c.bal.nh === b0.nh, `máy chủ: ${c.ck[0]?.no} CK ${ck} chờ đối soát, chưa vào số dư ngân hàng`);
await lan.keyboard.press('Alt+j'); await lan.w();
ok(!/Chuyển khoản/.test(await lan.getByTestId('rem-list').innerText()), 'nhân viên ngoài không thấy Chuyển khoản chờ (G3)');
await lan.esc();
await chu.reload2(); await chu.esc();
await chu.keyboard.press('Alt+j'); await chu.w();
await chu.getByRole('tab', { name: /Chuyển khoản chờ/ }).click(); await chu.w();
ok((await chu.getByTestId('rem-list').innerText()).includes(c.ck[0].no), 'Chủ (máy khác) thấy HĐ chờ đối soát');
await chu.getByTestId('rem-go').first().click(); await chu.w(600);
c = await cash();
ok(c.ck.length === 0 && c.bal.nh === b0.nh + ck && /Đã nhận tiền/.test(await toast(chu)), 'Đã nhận tiền: hết CK chờ, số dư ngân hàng tăng đúng số CK');
await chu.esc();

/* 3 · P11: phiếu chi của nhân viên ngoài cần PIN; số PC dùng chung dãy (G1); máy khác thấy */
await lan.keyboard.press('Alt+t'); await lan.w();
await lan.getByTestId('cs-cat').getByRole('button', { name: 'Ăn uống' }).click(); await lan.locator('#cs-amt').fill('30.000'); await lan.getByTestId('cs-ok').click();
await lan.pin(); await lan.w(400);
c = await cash();
const pc = c.docs.find((x) => x.cat === 'Ăn uống' && x.amt === 30000 && x.by === 'Lan');
ok(!!pc && /^PC\d{6}$/.test(pc.no) && (await lan.getByTestId('cs-list').innerText()).includes(pc.no), `Lan nhập PIN → phiếu chi ${pc?.no} lưu máy chủ (dãy PC chung với trả NCC)`);
ok(c.bal.tm === b0.tm - 30000, 'máy chủ: két −30.000 (Chủ thấy số dư)');
await lan.esc();

/* 4 · G4 cắt lẻ: Lan cắt 10 m từ đoạn #R-ĐK; máy khác vừa cắt 45 m → máy chủ từ chối, POS nạp đoạn mới; chọn lại 4 m → lưu */
await day();
ok((await lan.getByTestId('cut-plan').innerText()).includes('#R-ĐK'), 'hộp cắt: đoạn lẻ đầu kỳ #R-ĐK (50,5 m) từ máy chủ');
await lan.getByLabel('Số mét khách cần').fill('10'); await lan.getByLabel('Số mét khách cần').press('Enter'); await lan.w();
await lan.getByRole('button', { name: /THÊM VÀO GIỎ/ }).click(); await lan.w();
await call('POST', 'sales/invoices', { uid: 'cut-other', cid: 'walk', group: 'Lẻ', lines: [{ pid: 'day', vid: null, unit: 'm', qty: 45, total: 450000, cut: { mode: 'rem', q: 45, src: '#R-ĐK' } }],
  need: 450000, pay: { cash: 450000 }, discount: { type: 'vnd', val: 0 } });
await lan.keyboard.press('F9'); await lan.waitForSelector('#py-ok'); await lan.w();
await lan.locator('#py-ok').click(); await lan.w(800);
ok(/không còn đủ 10 m/.test(await lan.getByTestId('pay-err').innerText()), 'máy chủ từ chối: đoạn #R-ĐK không còn đủ 10 m');
await lan.esc();
ok(/Không có đoạn dở/.test(await lan.locator('[data-testid=line] button.tag').first().innerText()), 'POS nạp đoạn mới (còn 5,5 m): dòng báo cần chọn lại');
await lan.locator('[data-testid=line]').first().click({ position: { x: 40, y: 8 } }); await lan.locator('[data-testid=line]').first().getByRole('button', { name: /Thao tác dòng/ }).click(); await lan.w(); await lan.getByRole('menuitem', { name: /Xoá dòng/ }).first().click(); await lan.w();
await day();
await lan.getByLabel('Số mét khách cần').fill('4'); await lan.getByLabel('Số mét khách cần').press('Enter'); await lan.w();
await lan.getByRole('button', { name: /THÊM VÀO GIỎ/ }).click(); await lan.w();
const s0 = await stock('day');
await lan.keyboard.press('F9'); await lan.waitForSelector('#py-ok'); await lan.w();
await lan.locator('#py-ok').click(); await lan.waitForSelector('[data-testid=rcp-saved]'); await lan.w(400);
await lan.getByRole('button', { name: /BILL MỚI/ }).click(); await lan.w();
const ct = await cutOf();
ok(ct.rem.length === 1 && ct.rem[0].id === '#R-ĐK' && ct.rem[0].len === 1.5 && ct.rolls === 2 && (await stock('day')) === s0 - 4, 'cắt 4 m từ #R-ĐK: còn 1,5 m, 2 cuộn nguyên, tồn −4');

/* 5 · G6 phiếu báo kho: Lan đếm Băng keo non 45 (máy 50) → Chủ duyệt ở máy khác → tồn 45 */
await lan.evaluate(() => { location.hash = '#/mua-hang'; }); await lan.waitForSelector('[role=tablist]'); await lan.getByRole('tab', { name: /Cần mua/ }).click(); await lan.w();
await lan.keyboard.press('Alt+b'); await lan.w();
await lan.click('#bk-f'); await lan.keyboard.type('bang keo non'); await lan.w(); await lan.keyboard.press('Enter'); await lan.w();
await lan.keyboard.type('45'); await lan.w(60);
await lan.fill('#bk-n-0', '10'); await lan.w(60); /* cần mua → có dòng ở Cần mua (kiểm khoá ô Tồn sau duyệt) */
await lan.click('#bk-send'); await lan.w(600);
ok(/Đã gửi BK\d{6}: 1 món lệch chờ duyệt/.test(await toast(lan)), 'Lan gửi phiếu báo kho BK…, máy chủ đánh số · ' + await toast(lan));
await chu.reload2(); await chu.esc();
await chu.evaluate(() => { location.hash = '#/mua-hang'; }); await chu.waitForSelector('[role=tablist]'); await chu.getByRole('tab', { name: /Cần mua/ }).click(); await chu.w();
await chu.click('#nv-ton'); await chu.w();
await chu.locator('[data-testid=ton-t] tr[data-ti]', { hasText: 'Băng keo non' }).last().locator('input[type=checkbox]').check(); await chu.click('#t-ok'); await chu.w(600);
ok(/Đã cập nhật tồn 1 món · phiếu điều chỉnh/.test(await toast(chu)) && (await stock('bang')) === 45, 'Chủ duyệt ở máy khác: tồn Băng keo non = 45');
await chu.click('#nv-need'); await chu.w(600); /* người dùng 2026-12-01: đã duyệt tồn → ô Tồn ở Cần mua khoá */
{ const r = chu.locator('tr', { hasText: 'Băng keo non' }).first(); ok(await r.count() > 0 && await r.locator('[data-testid^=n-lk-]').count() === 1 && /45/.test(await r.locator('[data-testid^=n-lk-]').innerText()), 'Cần mua: Băng keo non ô Tồn khoá 45 sau khi duyệt'); }

{ /* người dùng 2026-12-01: Cần mua lọc theo nhóm (cả nhóm con) */
  const cg = await call('GET', 'catalog'), bc = cg.products.find((p) => p.id === 'bang').cat, cn = (function f(cs) { for (const c of cs) { if (c.id === bc) return c.name; const r = f(c.children ?? []); if (r) return r; } return ''; })(cg.cats ?? cg.categories ?? []);
  const nOther = () => chu.locator('tr[data-ni], tbody tr').filter({ hasNotText: 'Băng keo non' }).count();
  await chu.fill('#nf-cat', cn.split(' ')[0]); await chu.w(500);
  ok(/\d+ dòng/.test(await chu.locator('[role=listbox][aria-label="Lọc theo nhóm"] [role=option]').first().innerText()), `lọc nhóm: gợi ý ghi số dòng cần mua (${cn})`);
  await chu.keyboard.press('Enter'); await chu.w(500);
  const names = await chu.locator('tbody tr').allInnerTexts();
  ok(names.some((t) => t.includes('Băng keo non')) && names.filter((t) => t.trim()).every((t) => !/Dây điện 2.5/.test(t)), `lọc nhóm "${cn}": còn Băng keo non, không còn hàng nhóm khác`);
  await chu.fill('#nf-cat', 'Sơn'); await chu.w(500); await chu.keyboard.press('Enter'); await chu.w(500);
  ok(!(await chu.locator('tbody tr', { hasText: 'Băng keo non' }).count()), 'lọc nhóm "Sơn": không còn Băng keo non (nhóm Van & phụ kiện)');
  await chu.click('#nf-cat-x'); await chu.w(400); /* người dùng 2026-12-01: nút × về tất cả */
  ok(await chu.locator('#nf-cat').inputValue() === '' && await chu.locator('tbody tr', { hasText: 'Băng keo non' }).count() > 0 && !(await chu.locator('#nf-cat-x').count()), 'bấm × ở ô lọc nhóm → về mọi nhóm, ô trống');
  await chu.fill('#nf-cat', 'Sơn'); await chu.w(400); await chu.keyboard.press('Enter'); await chu.w(300); await chu.fill('#n-q', 'xyz'); await chu.w(300);
  await chu.click('#n-clr'); await chu.w(400);
  ok(await chu.locator('#nf-cat').inputValue() === '' && await chu.locator('#n-q').inputValue() === '' && !(await chu.locator('#n-clr').count()) && await chu.locator('tbody tr', { hasText: 'Băng keo non' }).count() > 0, 'nút "Bỏ lọc" xoá mọi lọc một lần, nút tự ẩn');
  await chu.setViewportSize({ width: 360, height: 800 }); await chu.w(400);
  ok(await chu.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Cần mua 360: thanh lọc không tràn');
  await chu.setViewportSize({ width: 1440, height: 900 });
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
