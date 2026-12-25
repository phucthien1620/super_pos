/* GN-7 trên MÁY CHỦ THẬT ("đồng ý GN-7"), 1440 / 390: Chủ mở phiếu Đang giao → ô "Người giao nộp tiền luôn" tick sẵn, Alt+D một lần → Xong + phiếu thu Sổ quỹ
   chỉ phiếu này (phiếu khác cùng người giao vẫn chờ nộp) · bỏ tick → như cũ · xe ngoài có phí: chọn nộp phần còn lại · nhân viên không có ô. Tên / số là ví dụ. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const ship = async (no) => (await call('GET', 'sales/ships?days=7')).ships.find((x) => x.no === no);
const drvs = (await call('GET', 'sales/ships?days=7')).drivers, lan = drvs.find((d) => d.name === 'Lan').id;
const xe = (await call('POST', 'sales/drivers', { name: 'Xe GN7 ' + T, phone: '', plate: '', kind: 'xe' })).id;
const mkShip = async (u, drv, xfee = 0) => {
  const DL = { on: true, name: 'Khách GN7 ' + T, phone: '0908' + String(T).padStart(6, '0'), addr: `${T} Lê Lợi`, note: '', fee: 0, feeBy: 'Khách', cod: true };
  const b = await call('POST', 'sales/invoices', { uid: 'gn7' + u + T, cid: 'walk', group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: { cod: 24000 }, discount: { type: 'vnd', val: 0 }, delivery: DL });
  await call('POST', 'sales/ships', { no: b.ship, do: 'start', drv, xfee }); return b.ship;
};
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  let ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal]')].every((m) => m.scrollWidth <= m.clientWidth + 1));
  const open = async (no) => { await pg.evaluate((n) => { location.hash = '#/giao-nhan?pg=' + n; }, no); await pg.reload(); await w(1800); };
  const login = async (who) => { await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400); await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(800); await esc(); };
  try {
    const [a, b, c] = [await mkShip('a' + W, lan), await mkShip('b' + W, lan), await mkShip('c' + W, xe, 10000)];
    await call('POST', 'sales/ships', { no: a, do: 'done', got: 24000 }); /* phiếu khác của Lan đang chờ nộp */
    await login('Chủ'); await open(b);
    ok(await pg.isChecked('#pg-nop') && /Người giao nộp tiền luôn: 24\.000đ/.test(await pg.getByTestId('pg-nop').innerText()), `${W}: C1 ô "Người giao nộp tiền luôn: 24.000đ" tick sẵn`);
    ok(await fit(), `${W}: hộp phiếu giao không tràn`);
    await pg.focus('#pg-nop'); await kb.press('Alt+d'); await w(1500);
    const sb = await ship(b), sa = await ship(a);
    ok(sb.st === 'xong' && /^NT/.test(sb.nop) && sa.st === 'nop', `${W}: Alt+D một lần → phiếu này Xong, có phiếu thu ${sb.nop}; phiếu khác của Lan vẫn chờ nộp`);
    await open(c);
    ok(await pg.locator('input[name=pg-nh]').count() === 2, `${W}: C2 xe ngoài có phí → 2 lựa chọn nộp đủ / trừ phí`);
    await pg.check('input[name=pg-nh][value=tru]'); await w(150);
    ok(/14\.000đ/.test(await pg.getByTestId('pg-nop').innerText()), `${W}: C2 chọn trừ phí → nộp 14.000đ`);
    await pg.click('#pg-ok'); await w(600);
    const tt = (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' '); await w(900);
    const sc = await ship(c);
    ok(sc.st === 'xong' && /^NT/.test(sc.nop) && /đã nộp 14\.000đ vào tiền mặt/.test(tt), `${W}: C2 Xong, phiếu ${sc.nop}, báo "đã nộp 14.000đ vào tiền mặt"`);
    /* bỏ tick: như cũ */
    const d = await mkShip('d' + W, lan); await open(d);
    await pg.uncheck('#pg-nop'); await pg.click('#pg-ok'); await w(1500);
    ok((await ship(d)).st === 'nop', `${W}: bỏ tick → "Đã giao · chờ nộp tiền" như cũ`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/gn7-${W}.png` }).catch(() => {});
    /* nhân viên */
    const e = await mkShip('e' + W, lan);
    await ctx.close(); ctx = await br.newContext({ viewport: { width: W, height: H } }); pg = await ctx.newPage(); kb = pg.keyboard; pg.on('pageerror', (x) => errs.push(W + ': ' + x.message));
    await login('Lan'); await open(e);
    ok(await pg.locator('#pg-ok').isVisible() && !(await pg.locator('#pg-nop').count()), `${W}: nhân viên bấm Đã giao: không có ô nộp tiền luôn`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/gn7-${W}-err.png`, fullPage: true }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
