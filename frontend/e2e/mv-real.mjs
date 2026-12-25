/* MV trên MÁY CHỦ THẬT ("DUYỆT MÔ TẢ" + "đồng ý" 2026-11-19, docs/PHOI-HOP.md): mã cũ (phần mềm cũ) quét / gõ ra đúng hàng + đơn vị,
   không phân biệt hoa thường; ô tìm ghi "mã cũ". 1440 / 390 / 320. Hàng / mã là ví dụ. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;

const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844], [320, 640]]) {
  const A = `mv${W}${T}`, NA = `Băng keo MV ${W} ${T}`, OLD = `kvmv${W}${T}`;
  await call('POST', 'catalog/products', { id: A, code: 'MV' + W + T, name: NA, alias: '', spec: '', brand: '', cat: 'dn-ong', floor: 0, costFix: 5000, gp: {}, warranty: 'Không',
    base: 10000, units: [{ n: 'cuộn', f: 1 }, { n: 'cây', f: 10 }], saleUnit: 'cuộn', buyUnit: 'cuộn',
    bars: [{ c: OLD, u: 'cuộn', k: '', src: 'cu' }, { c: OLD.toUpperCase() + 'C', u: 'cây', k: '', src: 'cu' }] });
  await call('POST', 'inventory/adjust', { why: 'Tồn khi tạo hàng', lines: [{ pid: A, v: 100 }] });
  const got = (await call('GET', 'catalog')).products.find((p) => p.id === A);
  ok(got.bars.filter((b) => b.src === 'cu').length === 2, `${W}: máy chủ giữ 2 mã cũ`);
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const ln = () => pg.locator('[data-testid=line]').filter({ hasText: NA });
  const cart = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const grid = async () => { if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Lan' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForSelector('[data-pid]'); await w(500);
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    /* gõ một phần mã cũ, chữ hoa → ô ghi "mã cũ" */
    await pg.fill('#q', OLD.slice(0, -2).toUpperCase()); await w(800);
    const hit = pg.locator(`[data-pid="${A}"]`).first();
    ok(await hit.count() === 1 && /mã cũ/.test(await hit.getByTestId('bc-hit').innerText()), `${W}: gõ một phần mã cũ (chữ hoa) ra hàng, ghi "mã cũ"`);
    /* quét / gõ đủ mã cũ chữ hoa (mã lưu chữ thường) + Enter → 1 cuộn */
    await pg.fill('#q', OLD.toUpperCase()); await w(600); await pg.press('#q', 'Enter'); await w(700);
    await cart();
    ok(await ln().count() === 1 && /cuộn/.test(await ln().innerText()), `${W}: Enter mã cũ khác hoa thường → giỏ 1 cuộn`);
    await grid();
    /* mã cũ của đơn vị cây, gõ chữ thường */
    await pg.fill('#q', OLD + 'c'); await w(600); await pg.press('#q', 'Enter'); await w(700);
    await cart();
    ok(/cây/.test(await pg.locator('[data-testid=line]').filter({ hasText: NA }).allInnerTexts().then((x) => x.join(' | '))), `${W}: mã cũ của đơn vị cây → dòng tính theo cây`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: không tràn ngang`);
    await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/mv-${W}.png` }).catch(() => {});
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n')[0]}`); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/mv-${W}-err.png` }).catch(() => {}); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
