/* POS đợt 3 với máy chủ THẬT ("đồng ý Đ3-1…Đ3-5", 2026-10-25; DUYỆT WIREFRAME POS đợt 24/10). Chạy qua e2e/real.sh.
   Đ3-3: Báo hết vào Cần mua ở máy chủ (dùng chung mọi quầy) kèm dấu tồn; "✓ Đã báo" giữ qua tải lại trang, tồn đổi thì nút hiện lại.
   Đ3-2: bán theo dải với giá máy chủ tính theo Khung & giá, trừ tồn đúng loại; ⓘ không in ra bill.
   Đ3-5: lệnh in gửi máy chủ — bill có dòng bảo hành / chỉ "Kèm phiếu bảo hành" theo ô chọn lúc in, tự in Phiếu bảo hành.
   Hàng là ví dụ; cách làm dùng cho mọi hàng. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const P = (o) => ({ alias: '', spec: '', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, base: 0, cat: 'dn-van', ...o });
for (const d3 of [P({ id: 'd3het', code: 'D3-HET', name: 'Khoá tủ đợt ba', base: 30000 }), P({ id: 'd3bh', code: 'D3-BH', name: 'Ổ cắm đợt ba', base: 45000, warranty: '12 tháng', warrantyOwn: true })])
  await call('POST', 'catalog/products', d3).catch(() => call('PUT', 'catalog/products/' + d3.id, d3));
/* Đ3-2: hàng có Khung & giá (thuộc tính kiểu Số); máy chủ tính giá theo khung khi lưu */
const D = (await call('GET', 'catalog')).attrDefs;
for (const a of [{ key: 'loai', label: 'Loại', values: ['Trơn', 'Răng'] }, { key: 'ban', label: 'Bản', values: ['A', 'B'] }, { key: 'soin', label: 'Số (inch)', kind: 'so', unit: 'inch', step: 1, values: [] }])
  if (!D.some((x) => x.key === a.key)) D.push(a);
await call('PUT', 'catalog/settings/attrDefs', D);
const rows = [{ b: 'Trơn|B', f: 50, t: 55, how: 'so', amt: 1100 }, { b: 'Răng|B', f: 50, t: 55, how: 'soi', amt: 70000 }], ks = rows.flatMap((r) => [50, 51, 52, 53, 54, 55].map((n) => r.b.replace('|', '-') + '-' + n));
const cu = P({ id: 'd3cu', code: 'D3-CU', name: 'Dây đai đợt ba', units: [{ n: 'sợi', f: 1 }], saleUnit: 'sợi', buyUnit: 'sợi',
  variants: { attrs: [{ key: 'loai', label: 'Loại', values: ['Trơn', 'Răng'] }, { key: 'ban', label: 'Bản', values: ['B'] }, { key: 'soin', label: 'Số (inch)', kind: 'so', values: ['50', '51', '52', '53', '54', '55'], kh: { rnd: 1000, rows } }],
    price: Object.fromEntries(ks.map((k) => [k, 0])), stock: {} } });
await call('POST', 'catalog/products', cu).catch(() => call('PUT', 'catalog/products/' + cu.id, cu));
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: ks.map((k) => ({ pid: 'd3cu', vid: k, v: k === 'Răng-B-52' ? 0 : 4 })) });
const need = async () => (await call('GET', 'purchase')).need.filter((x) => x.pid === 'd3het');
await call('PUT', 'purchase/board/need', (await call('GET', 'purchase')).need.filter((x) => x.pid !== 'd3het'));

const br = await chromium.launch(), errs = [];
let pg;
const sent = []; /* lệnh in gửi máy chủ (POST print/jobs): html phiếu */
const newPg = async () => { pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); pg.on('pageerror', (e) => errs.push(e.message));
  pg.on('request', (r) => { if (r.method() === 'POST' && /print\/jobs$/.test(r.url())) sent.push(JSON.parse(r.postData() || '{}')); }); };
await newPg();
const w = (t = 250) => pg.waitForTimeout(t), kb = { press: (k) => pg.keyboard.press(k), type: (t, o) => pg.keyboard.type(t, o) };
const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
const tile = (pid) => pg.locator(`[data-pid="${pid}"]`).first();
const find = async (q) => { await pg.locator('#q').click(); await pg.fill('#q', q); await w(400); };
const login = async (n) => {
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
  await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
  await pg.waitForSelector('[data-pid]'); await w(500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
};
try {
  /* ---------- Đ3-3 Báo hết ---------- */
  await login('Lan');
  await find('khoa tu dot ba');
  ok(/^Hết$|^HẾT HÀNG$/m.test(await tile('d3het').innerText()), 'tồn 0: ô ghi Hết');
  const menu = async () => { await tile('d3het').getByTestId('t-more').click(); await w(300); const it = pg.getByRole('menuitem', { name: /Báo hết hàng/ }); const n = await it.count(); return { it, n }; }; /* POS-17: Báo hết trong ⋯ */
  await (await menu()).it.click(); await w(1200);
  const n1 = await need();
  ok(n1.length === 1 && n1[0].sig === '0' && n1[0].by === 'Lan', 'nhân viên Báo hết → Cần mua ở máy chủ có hàng, kèm dấu tồn: ' + JSON.stringify(n1));
  await newPg(); await login('Chủ'); await find('khoa tu dot ba');
  ok(await tile('d3het').getByTestId('t-rep-ok').isVisible(), 'quầy khác (Chủ, máy khác): vẫn "✓ Đã báo"');
  /* bán 1 (cho phép âm kho) → tồn −1 → nút Báo hết hiện lại */
  await tile('d3het').click(); await w(); await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await pg.click('#py-ok'); await w(1500);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  await find('khoa tu dot ba');
  { const m = await menu(); ok(m.n === 1, 'tồn thay đổi sau khi bán → Báo hết hiện lại trong ⋯'); await kb.press('Escape'); await w(200); }
  /* ---------- Đ3-2 bán theo dải (giá do máy chủ tính theo khung) ---------- */
  const cart = () => pg.evaluate(() => [...document.querySelectorAll('[data-testid=line]')].map((x) => x.querySelector('[data-testid=ln-name]').textContent + ' @' + x.querySelector('[aria-label="Đơn giá"]').value + ' × ' + x.querySelector('[aria-label="Số lượng"]').value));
  await pg.locator('#q').click(); await pg.fill('#q', '2*b52'); await w(400); await kb.press('Enter'); await w();
  ok(await pg.getByTestId('band').isVisible() && /1\s*Răng B51 \(4\)[\s\S]*2\s*Răng B53 \(4\)/.test(await pg.getByTestId('band-near').innerText()), '"2*b52" trùng → hộp chọn nhanh; Răng B52 hết → số gần B51 · B53');
  await kb.press('t'); await w();
  ok((await cart()).some((x) => /Trơn\/B\/52.*@58\.000 × 2$/.test(x)), 'phím T → Trơn B52 × 2, giá máy chủ 52 × 1.100 → 58.000');
  await pg.locator('#q').click(); await pg.fill('#q', 'rang b52'); await w(400); await kb.press('Enter'); await w(); await kb.press('1'); await w();
  ok((await cart()).some((x) => /Răng\/B\/51.*@70\.000 × 1$/.test(x)), '"rang b52" hết → phím 1 lấy Răng B51 (giá sợi 70.000)');
  ok(/52 × 1\.100 = 57\.200 → làm tròn 58\.000/.test(await pg.evaluate(() => [...document.querySelectorAll('[data-testid=ln-kh]')].map((x) => x.title).join('|'))), 'ⓘ cách tính giá theo khung máy chủ');
  sent.length = 0; await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await pg.click('#py-ok'); await pg.waitForSelector('[data-testid=rcp-go]'); await pg.getByTestId('rcp-go').click(); /* IN-7: xem trước rồi IN & BILL MỚI */ await w(2000);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
  const st = (await call('GET', 'catalog')).products.find((x) => x.id === 'd3cu').variants.stock;
  ok(st['Trơn-B-52'] === 2 && st['Răng-B-51'] === 3, 'thanh toán: máy chủ trừ tồn đúng loại (Trơn B52 4 → 2 · Răng B51 4 → 3)');
  const bh = sent.find((x) => /^Bill khách/.test(x.title))?.html ?? '';
  ok(/Trơn\/B\/52/.test(bh) && !/ⓘ|Khung & giá/.test(bh), 'bill in có dòng hàng, không có ⓘ / cách tính giá');
  /* ---------- Đ3-5 in bảo hành (lệnh in thật gửi máy chủ) ---------- */
  const sell = async (warl) => {
    await find('o cam dot ba'); await tile('d3bh').click({ position: { x: 24, y: 14 } }) /* POS-2: giữa ô có nhãn BH */; await w(); await pg.locator('#q').focus(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await kb.press('Alt+i'); await w();
    const auto = await pg.getByRole('checkbox', { name: 'Phiếu bảo hành', exact: true }).isChecked();
    if (!warl) await pg.uncheck('#op-warl');
    sent.length = 0; await pg.click('#py-ok'); await pg.waitForSelector('[data-testid=rcp-go]'); await pg.getByTestId('rcp-go').click(); /* IN-7: xem trước rồi IN & BILL MỚI */ await w(2000);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
    return { auto, bill: sent.find((x) => /^Bill khách/.test(x.title))?.html ?? '', war: sent.find((x) => /^Phiếu bảo hành/.test(x.title))?.html ?? '' };
  };
  let r = await sell(true);
  ok(r.auto && /BH Ổ cắm đợt ba: 12 tháng/.test(r.bill) && /PHIẾU BẢO HÀNH/.test(r.war), 'bill có hàng BH: tự tick Phiếu bảo hành, lệnh in bill có dòng "BH Ổ cắm đợt ba: 12 tháng" + phiếu bảo hành');
  r = await sell(false);
  ok(/Kèm phiếu bảo hành/.test(r.bill) && !/BH Ổ cắm/.test(r.bill), 'tắt dòng BH lúc in → lệnh in bill chỉ ghi "Kèm phiếu bảo hành"');
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
} finally {
  await br.close();
}
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
