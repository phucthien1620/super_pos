/* POS-14 trên MÁY CHỦ THẬT ("đồng ý POS-14", wireframe pos-14.html · t148): giỏ máy tính kéo / ← → đổi độ rộng, nhỏ nhất = độ rộng cũ
   clamp(350, 34vw, 470), tới 760 / 60% màn hình, nhớ trên máy, Home về mặc định · cột ĐVT không cắt chữ (ví dụ "cuộn 100 m") · điện thoại không có vạch chia. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, PID = 'p14' + T, NM = 'Dây điện đôi ' + T;
await call('POST', 'catalog/products', { id: PID, code: 'P14' + T, name: NM, cat: 'son', base: 9000, units: [{ n: 'm', f: 1 }, { n: 'cuộn 100 m', f: 100 }], saleUnit: 'm', buyUnit: 'cuộn 100 m' });
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [1280, 800], [1024, 768], [390, 844], [320, 640]]) {
  const ph = W < 1024, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const cw = () => pg.evaluate(() => Math.round(document.querySelector('aside[aria-label="Giỏ hàng"]').getBoundingClientRect().width));
  /* chữ đơn vị đang chọn (đo canvas theo font ô chọn) lọt trong ô chọn trừ đệm + mũi tên 24px · ô SL không bị ép (≥ 70px; 320: như cũ) */
  const uok = () => pg.evaluate(() => { const c = document.createElement('canvas').getContext('2d');
    return [...document.querySelectorAll('[data-testid=ln-per] select')].every((s) => { const cs = getComputedStyle(s); c.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; return c.measureText(s.value).width <= s.clientWidth - 24; }); });
  const qok = async () => { const r = await pg.evaluate(() => [...document.querySelectorAll("[data-testid=qbox]")].map((q) => Math.round(q.getBoundingClientRect().width))); return r.every((x) => x >= (W === 320 ? 54 : 70)); }; /* 320: như trước POS-14 (cột ĐVT 58px) */
  const fit = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const D = Math.max(350, Math.min(470, Math.round(W * 0.34)));
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
    await pg.waitForSelector('[data-pid]'); await w(500); await esc();
    await pg.fill('#q', NM); await w(600); await pg.locator(`[data-pid="${PID}"]`).first().click(); await w();
    await pg.fill('#q', 'keo'); await w(600); await kb.press('Enter'); await w();
    if (ph) { await pg.getByLabel('Xem giỏ').click(); await w(); }
    await pg.locator('[data-testid=line]').first().locator('[data-testid=ln-per] select').selectOption('cuộn 100 m'); await w();
    ok(await qok(), `${W}: ô SL không bị ép (≥ 70px; 320: như cũ)`);
    if (W >= 390 && W < 1024 || W === 1440) ok(await uok(), `${W}: ĐVT "cuộn 100 m" không cắt chữ`);
    if (!ph) {
      if (W === 1024) { await pg.focus('[data-testid=cart-sep]'); await kb.press('ArrowLeft'); await w(); ok(await uok() && await qok(), `${W}: giỏ hẹp 350 → kéo rộng 390: ĐVT hiện đủ, ô SL đủ`); await kb.press('Home'); await w(); }
      ok(await cw() === D, `${W}: giỏ mặc định = độ rộng cũ ${D} · ${await cw()}`);
      await pg.focus('[data-testid=cart-sep]'); await kb.press('ArrowLeft'); await kb.press('ArrowLeft'); await w();
      const want = Math.min(D + 80, Math.max(D, Math.min(760, Math.round(W * 0.6), W - 620)));
      ok(await cw() === want && await pg.getAttribute('[data-testid=cart-sep]', 'aria-valuenow') === String(want), `${W}: ← hai lần rộng thêm 80 → ${want} · ${await cw()}`);
      for (let i = 0; i < 15; i++) await kb.press('ArrowLeft');
      await w(); ok(await cw() === Math.max(D, Math.min(760, Math.round(W * 0.6), W - 620)), `${W}: tối đa 760 / 60% màn hình · ${await cw()}`);
      /* người dùng 2026-11-21: kéo giỏ rộng làm mất ô tìm → phần hàng giữ ≥ 620px, ô tìm đủ rộng, nút công cụ một hàng (chỉ biểu tượng khi hẹp) */
      const sq = await pg.evaluate(() => { const q = document.getElementById('q').closest('label').getBoundingClientRect(), bar = document.getElementById('q').closest('label').parentElement.getBoundingClientRect(); return { q: Math.round(q.width), h: Math.round(bar.height) }; });
      ok(sq.q >= 200 && sq.h <= 60, `${W}: giỏ rộng tối đa: ô tìm ${sq.q}px, thanh công cụ một hàng (${sq.h}px)`);
      ok(/\d+ dòng/.test(await pg.getByTestId('c-count').innerText()), `${W}: giỏ ghi số dòng / món "${await pg.getByTestId('c-count').innerText()}"`);
      for (let i = 0; i < 25; i++) await kb.press('ArrowRight');
      await w(); ok(await cw() === D, `${W}: không hẹp hơn độ rộng cũ ${D} · ${await cw()}`);
      await kb.press('Shift+ArrowLeft'); await kb.press('Shift+ArrowLeft'); await w();
      const W2 = Math.min(D + 20, Math.max(D, Math.min(760, Math.round(W * 0.6), W - 620)));
      await pg.reload(); await pg.waitForSelector('[data-pid]'); await w(800); await esc();
      ok(await cw() === W2, `${W}: Shift ← 10 px, tải lại vẫn nhớ ${W2} · ${await cw()}`);
      const b = await pg.locator('[data-testid=cart-sep]').boundingBox();
      await pg.mouse.move(b.x + 4, b.y + 200); await pg.mouse.down(); await pg.mouse.move(b.x - 56, b.y + 200, { steps: 6 }); await pg.mouse.up(); await w();
      ok(Math.abs(await cw() - Math.min(W2 + 60, Math.max(D, Math.min(760, Math.round(W * 0.6), W - 620)))) <= 2, `${W}: kéo vạch chia sang trái 60 px · ${await cw()}`);
      await pg.focus('[data-testid=cart-sep]'); await kb.press('Home'); await w();
      ok(await cw() === D && await pg.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'), `${W}: Home về mặc định ${D}, focus thấy rõ`);
      ok(await qok(), `${W}: ô SL vẫn đủ sau khi đổi độ rộng`);
      await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/pos14-${W}.png` }).catch(() => {});
    } else {
      ok(await pg.locator('[data-testid=cart-sep]').isHidden(), `${W}: điện thoại không có vạch chia`);
      await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/pos14-${W}.png` }).catch(() => {});
    }
    ok(await fit(), `${W}: không tràn ngang`);
    await pg.evaluate(() => { try { localStorage.removeItem('pos.cartW'); } catch { /* */ } });
  } catch (e) { ok(false, W + ': lỗi ' + e.message.split('\n')[0]); await pg.screenshot({ path: (process.env.SHOT || '/tmp') + `/pos14-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
await br.close();
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
process.exit(fail ? 1 : 0);
