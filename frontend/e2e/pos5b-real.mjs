/* POS-5b trên MÁY CHỦ THẬT ("đồng ý POS-5bC1…C7", wireframe pos-5b.html · t127): nút ngắn "1 bó + 2 cây: xin áp giá bó (PIN)" · rê chuột hiện giá tương đương ·
   nhân viên chưa có quyền → PIN Chủ, dòng ghi "duyệt: Chủ" · đơn vị "Cân" (kg): cả dòng sang kg ước tính, con trỏ vào ô kg, gõ số cân thật · thu tiền: máy chủ nhận (mã duyệt từng dòng) ·
   Chủ bật "Được áp giá gói" → nhân viên áp ngay. Hàng / đơn vị là ví dụ. Kho theo mét đã cắt: sales/test_pos5b.py. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, A = 'p5a' + T, B = 'p5k' + T, NA = 'Ống gói 5b ' + T, NB = 'Dây cân 5b ' + T;
const P = (x) => ({ alias: '', spec: '', brand: '', cat: 'dn-ong', floor: 0, costFix: 3000, gp: {}, warranty: 'Không', ...x });
await call('POST', 'catalog/products', P({ id: A, code: 'P5A' + T, name: NA, base: 10000, units: [{ n: 'cây', f: 1 }, { n: 'bó', f: 10, fixed: 89500 }], saleUnit: 'cây', buyUnit: 'cây' }));
await call('POST', 'catalog/products', P({ id: B, code: 'P5K' + T, name: NB, base: 9500, units: [{ n: 'm', f: 1 }, { n: 'kg', f: 5, fixed: 40000, w: true }], saleUnit: 'm', buyUnit: 'm' }));
await call('POST', 'inventory/adjust', { why: 'Kiểm kê', lines: [{ pid: A, v: 100 }, { pid: B, v: 500 }] });
const lan = (await call('GET', 'auth/staff')).find((u) => u.name === 'Lan');

const br = await chromium.launch(), errs = [], seen = new Set();
for (const [W, H] of [[1440, 900], [390, 844]]) {
  await call('PATCH', 'auth/staff/' + lan.id, { perms: [] });
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const L = (pid) => pg.locator('[data-testid=line]').filter({ hasText: pid === A ? NA : NB }), tot = (pid) => L(pid).getByTestId('ln-tot').inputValue(), pk = (pid) => L(pid).locator('[data-pk]');
  const cartOpen = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const cartClose = async () => { if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };
  const add = async (pid, nm, q) => {
    await cartClose(); await pg.fill('#q', nm); await w(600); await pg.locator(`[data-pid="${pid}"]`).first().click({ position: { x: 20, y: 20 } }); await w();
    await cartOpen(); const x = L(pid).getByLabel('Số lượng'); await x.fill(String(q)); await x.press('Enter'); await w();
  };
  const pin = async () => { await pg.waitForSelector('#pin-in'); await pg.getByRole('radio', { name: 'Chủ' }).click().catch(() => {}); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(800); };
  const login = async (n) => { await pg.locator('[role=option]', { hasText: n }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForSelector('[data-pid]'); await w(500); await esc(); };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400); await login('Lan');
    await add(A, NA, 12);
    ok(/1 bó \+ 2 cây: xin áp giá bó \(PIN\) · −10\.500đ/.test(await pk(A).innerText()), `${W}: nhân viên chưa quyền: "1 bó + 2 cây: xin áp giá bó (PIN) · −10.500đ"`);
    if (!ph) { await pk(A).hover(); await w(300); ok(await L(A).getByTestId('ln-pkt').isVisible() && /Giá bó 89\.500đ ≈ 8\.950đ\/cây · lẻ 10\.000đ\/cây/.test(await L(A).getByTestId('ln-pkt').innerText()), `${W}: rê chuột hiện giá tương đương`); }
    await pk(A).focus(); await w(200);
    ok(await L(A).getByTestId('ln-pkt').isVisible(), `${W}: Tab / focus tới nút cũng hiện giá tương đương`);
    await pk(A).click(); await pin();
    ok(await tot(A) === '109.500' && /duyệt: Chủ/.test(await L(A).innerText()) && /Về giá cây/.test(await pk(A).innerText()), `${W}: PIN Chủ → áp 109.500, dòng ghi "duyệt: Chủ"`);
    await add(B, NB, 42);
    ok(/≈ 8,4 kg: xin áp giá kg \(PIN\) · −63\.000đ/.test(await pk(B).innerText()), `${W}: hàng cân: "≈ 8,4 kg: xin áp giá kg (PIN) · −63.000đ"`);
    await pk(B).click(); await pin();
    ok(await pg.evaluate(() => document.activeElement?.hasAttribute('data-wq')) && await tot(B) === '336.000', `${W}: áp kg → cả dòng 8,4 kg = 336.000, con trỏ ở ô kg`);
    ok(/cân rồi gõ số kg/.test(await L(B).innerText()) && !/\+ /.test(await L(B).getByTestId('ln-r3').innerText()), `${W}: dòng nhắc cân, không tách "kg + m"`);
    await kb.type('8,6', { delay: 60 }); /* gõ tay: POS-Q1 coi < 35ms/ký tự là máy quét */ await kb.press('Enter'); await w();
    ok(await tot(B) === '344.000', `${W}: gõ 8,6 kg cân thật → 344.000 · ${await tot(B)}`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=line]')].every((l) => l.scrollWidth <= l.clientWidth + 1)), `${W}: dòng giỏ không tràn`);
    await cartClose(); await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w();
    await pg.locator('#py-ok').click(); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(600);
    const inv = (await call('GET', 'sales/invoices')).invoices.find((x) => x.lines.some((l) => l.pid === A) && !seen.has(x.no)); seen.add(inv?.no);
    const la = inv?.lines.find((l) => l.pid === A), lb = inv?.lines.find((l) => l.pid === B);
    ok(la && +la.total === 109500 && lb && lb.unit === 'kg' && +lb.qty === 8.6 && +lb.total === 344000, `${W}: máy chủ nhận HĐ ${inv?.no} (mã duyệt từng dòng): gói 109.500 · 8,6 kg 344.000`);
    await pg.getByRole('button', { name: /BILL MỚI/ }).click().catch(() => {}); await w();
    /* Chủ bật quyền → nhân viên áp ngay */
    await call('PATCH', 'auth/staff/' + lan.id, { perms: ['goi'] });
    await pg.reload(); await w(1500); if (await pg.locator('[data-testid=login]').count()) await login('Lan'); await esc();
    await add(A, NA, 12);
    ok(/1 bó \+ 2 cây: áp giá bó · −10\.500đ/.test(await pk(A).innerText()) && !/PIN/.test(await pk(A).innerText()), `${W}: có quyền "Được áp giá gói": nút không ghi PIN · ${await pk(A).allInnerTexts().catch(() => "?")} · dòng ${await L(A).count()}`);
    await pk(A).click(); await w();
    ok(!(await pg.locator('#pin-in').count()) && await tot(A) === '109.500', `${W}: có quyền: áp ngay, không hỏi PIN`);
    await pk(A).click(); await w();
    ok(await tot(A) === '120.000', `${W}: Về giá cây không cần PIN`);
    await L(A).getByLabel(/Xoá dòng|Xoá/).first().click().catch(() => {});
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/p5b-' + W + '.png' }); }
  await ctx.close();
}
await call('PATCH', 'auth/staff/' + lan.id, { perms: [] });
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
