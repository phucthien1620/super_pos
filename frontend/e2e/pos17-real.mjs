/* POS-17 ("DUYỆT WIREFRAME POS-17 code thẳng" 2026-12-16, pos-17.html): ô hàng 6 vùng — chip ③ (Đã mua · Hôm nay · Vừa bán · Giá đổi) cùng một dải,
   đáy ⑤ giá + tồn cùng dòng, giá các ô cùng hàng thẳng ngang · ô hẹp "T 30" · ⋯ ở cột nút góc phải, ẩn tới khi rê / focus · Báo hết trong ⋯ ·
   khối vốn ⑥ (GV-1) Vốn / Nhập / NCC thẳng cột có ngày, ô hẹp chỉ còn bao lâu · không tràn 1280 / 390 / 320. */
import { chromium } from 'playwright';
import { BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1280, 860], [390, 844], [320, 640]]) {
  const ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard;
  const w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  await pg.addInitScript(() => { try { localStorage.setItem('spos.grid.shw.v1', JSON.stringify({ pd: true, hn: true })); } catch { /* */ } });
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); } };
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/pos17-${W}-${n}.png` }) : null);
  const tile = (id) => pg.locator(`[data-testid=grid] [data-pid="${id}"]`).first();
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    await pg.fill('#q', 'keo'); await w(700); await pg.waitForSelector('[data-testid=grid] [data-pid="keo"]');
    const k = tile('keo');
    /* ③ Giá đổi là chip trong dải nhãn, không dòng riêng */
    ok(await k.locator('[data-testid=t-gb] [data-testid=t-pd]').count() === 1 && /^Giá đổi \d\d\/\d\d(\/\d\d)? · /.test((await k.getByTestId('t-pd').innerText()).trim()), `${W}: "Giá đổi dd/mm · bao lâu" là chip trong dải nhãn (${(await k.getByTestId('t-pd').innerText().catch(() => '')).trim()})`);
    /* ⑤ đáy: giá + tồn cùng dòng · nhãn tồn đủ / gọn theo bề rộng ô */
    const ft = await k.getByTestId('t-ft').evaluate((e) => { const b = e.querySelector('[data-testid=t-pw] b').getBoundingClientRect(), s = [...e.querySelectorAll('span')].find((x) => /^(Tồn|T|Sắp hết|Còn)\s/.test(x.innerText ?? '') && x.offsetWidth); const r = s?.getBoundingClientRect(); return { same: !!r && Math.abs((r.top + r.bottom) / 2 - (b.top + b.bottom) / 2) <= 6, t: s?.innerText ?? '', tw: e.closest('[data-pid]').getBoundingClientRect().width }; });
    ok(ft.same, `${W}: giá + tồn cùng dòng (${ft.t})`);
    ok(ft.tw < 150 ? /^(T|Còn) /.test(ft.t) : /^(Tồn|Sắp hết) /.test(ft.t), `${W}: ô ${Math.round(ft.tw)}px → nhãn tồn "${ft.t}"`);
    /* giá các ô cùng hàng thẳng ngang */
    await pg.fill('#q', ''); await w(700);
    const rows = await pg.evaluate(() => { const m = new Map(); for (const t of document.querySelectorAll('[data-testid=grid] > [data-pid]')) { const r = t.getBoundingClientRect(), b = t.querySelector('[data-testid=t-pw] b')?.getBoundingClientRect(); if (!b || r.top > innerHeight) continue; (m.get(Math.round(r.top)) ?? m.set(Math.round(r.top), []).get(Math.round(r.top))).push(Math.round(b.bottom)); } return [...m.values()].filter((x) => x.length > 1); });
    ok(rows.length > 0 && rows.every((x) => Math.max(...x) - Math.min(...x) <= 2), `${W}: giá các ô cùng hàng thẳng ngang (${JSON.stringify(rows.slice(0, 3))})`);
    /* ⋯ ở cột nút góc phải; máy tính ẩn tới khi rê / focus */
    const g0 = pg.locator('[data-testid=grid] > [data-pid]').first();
    ok(await g0.locator('[data-icons] [data-testid=t-more]').count() === 1, `${W}: ⋯ nằm ở cột nút góc phải`);
    if (W === 1280) {
      await pg.mouse.move(0, 0); await w(250);
      const o0 = await g0.getByTestId('t-more').evaluate((e) => getComputedStyle(e).opacity);
      await g0.hover(); await w(300); const o1 = await g0.getByTestId('t-more').evaluate((e) => getComputedStyle(e).opacity);
      await pg.mouse.move(0, 0); await g0.focus(); await w(300); const o2 = await g0.getByTestId('t-more').evaluate((e) => getComputedStyle(e).opacity);
      ok(o0 === '0' && o1 === '1' && o2 === '1', `${W}: ⋯ ẩn khi yên, hiện khi rê / focus (${o0}/${o1}/${o2})`);
      ok(await g0.evaluate((e) => getComputedStyle(e).outlineStyle !== 'none' || getComputedStyle(e).boxShadow !== 'none'), `${W}: ô focus bằng phím có viền`);
    }
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-testid=grid] > [data-pid]')].every((t) => { const r = t.getBoundingClientRect(); return [...t.querySelectorAll('[data-testid=t-ft], [data-testid=t-gb] > *, [data-testid=t-name]')].every((c) => c.getBoundingClientRect().right <= r.right + 1); })), `${W}: không tràn (đáy ô, chip, tên)`);
    await shot('grid');
    /* ⑥ khối vốn có ngày (giữ F3) */
    await pg.fill('#q', 'keo'); await w(700); await pg.locator('#q').focus(); await kb.down('F3'); await w(400);
    const cb = k.getByTestId('cost-age');
    const v = await cb.locator('[data-cb=v]').innerText().catch(() => ''), lai = await cb.innerText().catch(() => '');
    ok(/Lãi/.test(lai) && /Vốn/.test(lai), `${W}: khối vốn có Vốn + Lãi (${lai.replace(/\s+/g, ' ')})`);
    ok(ft.tw < 150 ? !/\d\d\/\d\d/.test(v) && /\d+n|hôm nay|cũ/.test(v) : /\d\d\/\d\d·(\d+n|hôm nay)|\d\d\/\d\d cũ/.test(v), `${W}: ngày vốn "${v}" (${ft.tw < 150 ? 'ô hẹp: chỉ bao lâu' : 'dd/mm·bao lâu'})`);
    ok(await cb.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${W}: khối vốn không tràn`);
    ok(await cb.evaluate((e) => { const l = [...e.querySelectorAll('.grid > b')].map((b) => Math.round(b.getBoundingClientRect().left)); return l.length < 2 || l.every((x) => x === l[0]); }), `${W}: giá Vốn / Nhập / NCC thẳng cột`);
    await shot('cost');
    await kb.up('F3'); await w(300);
    ok(await k.getByTestId('cost-age').count() === 0, `${W}: thả F3 → hết khối vốn`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi trang' + (errs.length ? ': ' + errs[0] : ''));
await br.close();
console.log(fail ? `POS17 FAIL ${fail}` : 'POS17 ALL PASS');
process.exit(fail ? 1 : 0);
