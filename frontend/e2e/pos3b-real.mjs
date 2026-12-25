/* Bước 3b với MÁY CHỦ THẬT: H4 ghim hàng ngay trên POS → máy chủ lưu bộ ghim; RMD-04 duyệt hàng nhân viên tạo (chờ duyệt) từ hộp Việc cần làm,
   gõ vốn ngay tại dòng → máy chủ: hàng "đang bán" + có vốn; P5 giỏ → hộp lập báo giá. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch();
const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
const errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 150) => pg.waitForTimeout(t);
const login = async (n) => { await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(500); };
const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } };
const { call } = await asUser('Chủ');
const cat = () => call('GET', 'catalog');

/* nhân viên ngoài tạo hàng → máy chủ để "chờ duyệt" */
const nv = await asUser('Lan');
await nv.call('POST', 'catalog/products', { id: 'luon', code: 'OLD-20', name: 'Ống luồn điện Ø20', cat: 'dn-ong', barcode: '', base: 12000, floor: 0, stock: 0, alias: '', spec: 'dài 2,9 m', brand: '',
  units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây', warranty: 'Không', gp: {} });
ok((await cat()).products.find((p) => p.id === 'luon')?.st === 'cho', 'máy chủ: hàng nhân viên ngoài tạo ở trạng thái chờ duyệt');

await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await login('Chủ');
await pg.waitForSelector('[data-pid]'); await esc();

/* RMD-04: duyệt ngay trong Việc cần làm */
await kb.press('Alt+j'); await w();
const row = pg.locator('[data-rid="pluon"]');
ok(await row.count() === 1 && /Hàng chờ duyệt/.test(await row.textContent()), 'Việc cần làm có "Hàng chờ duyệt: Ống luồn điện Ø20"');
await row.getByTestId('rem-go').click(); await w();
await pg.fill('#rd-cost', '8000'); await kb.press('Enter'); await w(1500);
const lu = (await cat()).products.find((p) => p.id === 'luon');
ok(lu.st === 'ban' && lu.costFix === 8000, `máy chủ: đã duyệt (đang bán) + vốn 8.000 (st=${lu.st}, vốn=${lu.costFix})`);
await esc();

/* H4: ghim hàng ngay trên POS */
await pg.locator('[data-pid=keo]').click({ button: 'right' }); await w();
await pg.getByRole('menuitem', { name: /Ghim/ }).click(); await w();
await pg.fill('#pin-new', 'Hàng Tết'); await kb.press('Control+Enter'); await w(1500);
const set = (await cat()).pinned.find((s) => s.name === 'Hàng Tết');
ok(!!set && set.enabled && set.items.includes('p:keo'), 'máy chủ: bộ ghim "Hàng Tết" có Keo dán ống');
ok(await pg.getByRole('tab', { name: 'Hàng Tết' }).count() === 1, 'POS có tab ghim "Hàng Tết"');

/* P5: giỏ → hộp lập báo giá điền sẵn */
await pg.getByRole('tab', { name: 'Hàng Tết' }).click(); await pg.locator('[data-pid=keo]').click(); await w();
await (async () => { if (await pg.locator('#b-conv').count()) return pg.click('#b-conv'); await pg.getByTestId('b-more').click(); await pg.getByTestId('b-conv').click(); })(); await w(500);
ok(/Lập báo giá mới/.test(await pg.locator('[data-modal]').last().textContent()) && (await pg.getByTestId('qe-lines').innerText()).startsWith('1 dòng hàng'), '"Lưu báo giá" ở giỏ: hộp lập phiếu mở trên POS, tóm tắt dòng của giỏ (C1 · E2)');

/* Dòng giỏ v3 trên dữ liệu máy chủ: sửa giá → hàng 3 ghi đủ "Giá sửa tay"; menu ⋯ → Giá gốc / Xoá dòng */
await kb.press('Escape'); await w(400);
const kl = pg.locator('[data-testid=line]').filter({ hasText: 'Keo dán' }).first();
await kl.getByLabel('Đơn giá').fill('25000'); await kl.getByLabel('Đơn giá').press('Enter'); await w(400);
if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
ok(!(await kl.getByTestId('ln-r3').count()) && await kl.getByTestId('ln-back').count() === 1, 'GG-1: giá sửa tay không ghi chữ ở hàng 3, có ↺ trong ô giá');
await kl.click({ position: { x: 40, y: 8 } }); await kl.getByRole('button', { name: /Thao tác dòng/ }).click(); await w();
await pg.getByRole('menuitem', { name: /Về giá niêm yết/ }).click(); await w(300);
ok(!(await kl.getByTestId('ln-r3').count()) && !(await kl.getByTestId('ln-back').count()), 'menu ⋯ → Về giá niêm yết: về giá thường, hết ↺');
const n0 = await pg.locator('[data-testid=line]').count();
await kl.click({ position: { x: 40, y: 8 } }); await kl.getByRole('button', { name: /Thao tác dòng/ }).click(); await w();
await pg.getByRole('menuitem', { name: /Xoá dòng/ }).click(); await w(300);
ok(await pg.locator('[data-testid=line]').count() === n0 - 1, 'menu ⋯ → Xoá dòng');

ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
