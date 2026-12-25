/* RL-1 Ra lẻ đợt C5–C8 trên MÁY CHỦ THẬT ("đồng ý" 2026-12-01, wireframe ra-le.html W4–W7) · 1280 / 390 / 320. Hàng, số là ví dụ.
   POS (Lan): ô nguồn "Xăng can" có nhãn "2 cỡ ra lẻ" · bấm ô → khung "Có sẵn" + "Đong / cân tại chỗ" · phím 1 → cỡ nhỏ nhất vào giỏ · gõ "1 xị" → tô sáng, Enter lấy chai sẵn,
   Alt+Enter đong · Chủ: Hàng hoá › Cần trộn / ra lẻ → nhóm theo nguồn → Giao việc (người làm, công) → phiếu đang giao + nguồn giữ (POS thấy "đang giữ")
   → Nhận kết quả, nguồn dùng thật vượt 3% → máy chủ trừ nguồn thật, cộng cỡ, sổ công. Không tràn, không lỗi JS. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => call('POST', 'catalog/products', { alias: '', spec: '', barcode: '', brand: '', floor: 0, warranty: 'Không', cat: 'son', gp: {}, saleUnit: o.units[0].n, buyUnit: o.units[0].n, ...o });
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const S = `xs${W}${T}`, X1 = `x1${W}${T}`, XX = `xx${W}${T}`, NS = `Xăng can ${W}${T}`;
  await P({ id: S, code: S.toUpperCase(), name: NS, base: 26000, units: [{ n: 'lít', f: 1 }, { n: 'can', f: 30 }], costFix: 22000, costMode: 'cd' });
  const sz = (id, rln, q, base, min) => P({ id, code: id.toUpperCase(), name: `Xăng ${rln} ${W}${T}`, base, min, units: [{ n: 'chai', f: 1 }], cb: { pack: true, rl: 0, rln, items: [{ pid: S, vid: '', unit: 'lít', q }] } });
  await sz(X1, 'chai 1L', 1, 28000, 10); await sz(XX, 'chai 1 xị', 0.25, 8000, 5);
  await call('POST', 'inventory/adjust', { why: 'e2e RL2', lines: [{ pid: S, v: 41 }, { pid: X1, v: 3 }, { pid: XX, v: 20 }] });
  const ph = W < 500, ctx = await br.newContext({ viewport: { width: W, height: 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 450) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(250); } };
  const lay = () => pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const login = async (n) => { await pg.goto(BASE + '#/'); await pg.reload(); await pg.waitForSelector('[data-testid=login]'); await w(400); await pg.locator('[role=option]', { hasText: n }).first().click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-pid]'); await w(700); await esc(); };
  const cartOpen = async () => { if (ph && await pg.getByLabel('Xem giỏ').count() && await pg.getByLabel('Xem giỏ').isVisible()) { await pg.getByLabel('Xem giỏ').click(); await w(); } };
  const cartClose = async () => { if (ph && await pg.getByRole('button', { name: 'Thu giỏ' }).count()) { await pg.getByRole('button', { name: 'Thu giỏ' }).click(); await w(); } };
  const tile = () => pg.locator(`[data-pid="${S}"]`).first();
  const pop = async () => { await cartClose(); await pg.fill('#q', NS); await w(800); await tile().click({ position: { x: 20, y: 20 } }); await pg.waitForSelector('[data-testid=amt-pop]'); await w(300); };
  const lines = async () => (await pg.locator('[data-testid=line]').allInnerTexts()).join(' | ');
  let s = '';
  try {
    s = 'POS Lan'; await login('Lan');
    await pg.fill('#q', NS); await w(800);
    ok(/2 cỡ ra lẻ/.test(await tile().getByTestId('t-rl').innerText().catch(() => '')) && /cần ra lẻ/.test(await tile().innerText()), `${W}: ô nguồn có "2 cỡ ra lẻ ▾" + "cần ra lẻ"`);
    await pop();
    const pt = await pg.getByTestId('amt-pop').innerText();
    ok(/CÓ SẴN/.test(pt) && /chai 1 xị[\s\S]*chai 1L/.test(pt) && /ĐONG · CÂN TẠI CHỖ/.test(pt) && /Còn (41 lít|\d+ \S+ · [\d,]+ lít lẻ)/.test(pt), `${W}: bấm ô → khung "Có sẵn" (1 xị, 1L) + dòng tồn "Còn … lít" + "Đong · cân tại chỗ" (RLN-1)`);
    ok(!(await lay()), `${W}: khung chọn không tràn`);
    await pg.getByTestId('amt-pop').focus(); await kb.press('1'); await w(500); await cartOpen();
    ok(/Xăng chai 1 xị/.test(await lines()), `${W}: phím 1 → "Xăng chai 1 xị" vào giỏ`);
    await pop(); await pg.fill('#amt-in', '1 xị'); await w(200);
    ok(/Có chai 1 xị sẵn/.test(await pg.getByTestId('amt-pv').innerText()), `${W}: gõ "1 xị" → tô sáng "Có chai 1 xị sẵn · Enter lấy cỡ sẵn · Alt+Enter đong"`);
    await pg.press('#amt-in', 'Alt+Enter'); await w(500); await cartOpen();
    ok(new RegExp(NS + '[\\s\\S]*1 xị|1 xị[\\s\\S]*' + NS).test(await lines()), `${W}: Alt+Enter → dòng đong 1 xị từ can`);
    await esc();
    s = 'Chủ giao việc'; await pg.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await ctx.clearCookies(); await login('Chủ');
    await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await pg.waitForSelector('#q'); await w(1000);
    if (ph) { await pg.getByRole('button', { name: /^Lọc/ }).first().click(); await w(300); await pg.click('[data-st=tron]'); await w(300); if (await pg.locator('[data-st=tron]').isVisible().catch(() => false)) await kb.press('Escape'); }
    else { await pg.getByTestId('tk-tron').click(); }
    await pg.waitForSelector('[data-testid=rl-need]'); await w(500);
    ok(/Xăng can[\s\S]*chai 1L/.test(await pg.locator(`[data-rlg="${S}"]`).innerText() + await pg.locator(`[data-rlrow="${X1}"]`).innerText()), `${W}: Cần trộn / ra lẻ: nhóm nguồn Xăng can, dòng chai 1L dưới tối thiểu`);
    await pg.getByTestId('rl-give').click(); await pg.waitForSelector('[data-testid=rlj]'); await w(300);
    await pg.selectOption('#rlj-who', 'd2'); await pg.fill('#rlj-cong', '1000'); await kb.press('Tab');
    ok(/Lấy: Xăng can[\s\S]*✓/.test(await pg.getByTestId('rlj-need').innerText()), `${W}: hộp giao việc: nguồn cần / còn ✓`);
    ok(!(await lay()), `${W}: hộp giao việc không tràn`);
    await pg.click('#rlj-ok'); await w(1500);
    const g = await call('GET', 'catalog/rl-jobs'), j = g.jobs.find((x) => x.lines.some((l) => l.pid === X1));
    ok(j && g.hold[S + '|'] > 0 && await pg.locator(`[data-rljob="${j.no}"]`).count() === 1, `${W}: phiếu ${j?.no} đang giao, nguồn giữ ${g.hold[S + '|']} lít`);
    s = 'Nhận kết quả';
    const q = j.need.find((x) => x.pid === S).q;
    await pg.click(`[data-rldone="${j.no}"]`); await pg.waitForSelector('[data-testid=rlj-used]'); await w(300);
    await pg.fill(`#rlj-u-${S}`, String(q + 1).replace('.', ',')); await kb.press('Tab'); await w(200);
    ok(/vượt 3%/.test(await pg.getByTestId('rlj-used').innerText()), `${W}: nguồn dùng thật +1 lít → "hao hụt … vượt 3%"`);
    await pg.click('#rlj-ok'); await w(1800);
    const c = await call('GET', 'catalog'), st = (id) => c.products.find((p) => p.id === id)?.stock;
    ok((await call('GET', 'catalog/rl-jobs')).jobs.every((x) => x.no !== j.no) && Math.abs(st(S) - (41 - q - 1)) < 1e-6 && st(X1) === 3 + j.lines.find((l) => l.pid === X1).n,
      `${W}: nhận → nguồn còn ${st(S)} lít (41 − dùng thật ${q + 1}), cỡ 1L ${st(X1)} (+${j.lines.find((l) => l.pid === X1).n})`);
  } catch (e) { ok(false, `${W}: lỗi ở ${s}: ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/rl2-${W}.png`, fullPage: true }); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
process.exit(fail ? 1 : 0);
