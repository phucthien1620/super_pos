/* MHG-1 trên MÁY CHỦ THẬT ("đồng ý MHG-1" 2026-11-25, wireframe mhg-1.html):
   A1 máy khác sửa vốn keo sau khi trang đã mở → nhập hàng: gợi ý giá dùng vốn cũ theo máy chủ (số vừa sửa) · A3 dòng ghi "từ PN-…", Bỏ + Hoàn tác ·
   A2 nhập keo lần 2 → dòng mới thay dòng cũ ("thay dòng PN-…") · sửa giá lẻ keo trong hồ sơ → gợi ý của keo tự bỏ · Bỏ tất cả ·
   B1 bill mới lấp số trống (1, 2, 6 → 3) · C1 tìm hàng khi nhập: thông số + tên phụ · D1 NCC mới = hộp riêng (liên hệ, địa chỉ) ·
   D2 hồ sơ NCC chỉ xem, Sửa → LƯU một lần · 390 / 320: thẻ gợi ý có nút Bỏ ≥ 44px, hộp NCC mới không tràn. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, NCC = `NCC MHG ${T}`;
const keo = async () => (await call('GET', 'catalog/products?ids=keo'))[0];
const sugB = async () => (await call('GET', 'purchase')).sug ?? [];
const k0 = await keo();
await call('PUT', 'catalog/products/keo', { ...k0, alias: 'keo ống nước', spec: 'lon 200 g' });
const sid = (await call('POST', 'purchase/suppliers', { name: NCC })).id;
const br = await chromium.launch(), errs = [];
for (const W of [1280, 390, 320]) {
  const ph = W < 768, ctx = await br.newContext({ viewport: { width: W, height: ph ? 800 : 900 }, ...(ph ? { isMobile: true, hasTouch: true } : {}) });
  const pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message));
  pg.on('dialog', (d) => void d.accept());
  const noX = () => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const esc = async () => { for (let i = 0; i < 4 && await pg.locator('[data-modal]').count(); i++) { await kb.press('Escape'); await w(250); } };
  let st = 'đăng nhập';
  try {
    if (ph) {
      await call('PUT', 'purchase/board/sug', [{ k: 'keo', pid: 'keo', vid: null, nm: 'Keo dán ống', oc: 20000, nc: 22000, ob: 31000, nb: 34000, st: 'sau', no: 'PN-T' + W, at: '2026-11-25' },
        { k: 'bang', pid: 'bang', vid: null, nm: 'Băng keo non', oc: 4000, nc: 4500, ob: 6000, nb: 7000, st: 'sau', no: 'PN-T' + W, at: '2026-11-25' }]).catch(() => {});
    }
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]');
    await pg.locator('[role=option]', { hasText: 'Chủ' }).first().click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1200); await esc();
    st = 'B1 số bill';
    const tabs = () => pg.getByTestId('btab').evaluateAll((a) => a.map((e) => e.querySelector('b')?.textContent));
    for (let i = 0; i < 5; i++) { await pg.getByRole('button', { name: 'Bill mới' }).first().click(); await w(150); }
    for (const n of [3, 4, 5]) { await pg.getByRole('button', { name: `Xoá bill B${n}` }).first().click(); await w(200); await esc(); }
    const t0 = await tabs();
    await pg.getByRole('button', { name: 'Bill mới' }).first().click(); await w(250);
    const t1 = await tabs();
    ok(JSON.stringify(t0) === '["B1","B2","B6"]' && t1.includes('B3') && !t1.includes('B7'), `${W}: B1 đang mở ${t0.join(' ')} → bill mới ${t1.filter((x) => !t0.includes(x)).join(' ')}`);
    if (!ph) {
      st = 'A1 nhập hàng';
      await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await pg.waitForSelector('[role=tab]'); await w(800);
      const old = (await keo()).costFix;
      await call('PUT', 'catalog/products/keo', { ...(await keo()), costFix: 15000 }); /* máy khác sửa vốn sau khi trang đã tải */
      const recv = async (price) => {
        await kb.press('n'); await pg.waitForSelector('#pn-sup, [data-testid=pn-pick]'); if (await pg.getByTestId('pn-pick').count()) { await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await pg.waitForSelector('#pn-sup'); } /* còn nháp (bộ khác để lại) */ await kb.type(NCC); await w(500); await kb.press('Enter'); await pg.waitForSelector('[data-testid=pn-sup-on]');
        await kb.type('1*KEO-100'); await w(600);
        const hit = await pg.getByTestId('pn-hits').innerText().catch(() => '');
        await kb.press('Enter'); await w(); await pg.fill('#pn-p-0', String(price)); await kb.press('Tab'); await w();
        await pg.getByTestId('pn-ok').click(); await pg.waitForSelector('[data-testid=pn-done], [data-testid=pn-err]'); await w(600);
        return hit;
      };
      const hit = await recv(600000);
      ok(/lon 200 g/.test(hit) && /tên phụ: keo ống nước/.test(hit), `${W}: C1 kết quả tìm có thông số + tên phụ: ${hit.split('\n')[0]}`);
      const row = pg.locator('[data-testid=pn-sug] tr[data-sr]').first();
      const rt = await row.innerText().catch(() => '');
      ok(/15\.000 →/.test(rt), `${W}: A1 vốn cũ theo máy chủ 15.000 (máy còn nhớ ${old}): ${rt.replace(/\s+/g, ' ').slice(0, 80)}`);
      const pn1 = (await row.getByTestId('sg-src').innerText()).match(/PN\d+/)?.[0];
      ok(!!pn1 && /\d\d\/\d\d/.test(await row.getByTestId('sg-src').innerText()), `${W}: A3 dòng ghi "từ ${pn1} · ngày"`);
      await row.getByTestId('sg-drop').click(); await w(300);
      ok(!(await pg.locator('[data-testid=pn-sug] tr[data-sr]').count()), `${W}: A3 Bỏ → dòng mất ngay`);
      await pg.getByRole('button', { name: 'Hoàn tác' }).first().click(); await w(300);
      ok(await pg.locator('[data-testid=pn-sug] tr[data-sr]').count() === 1, `${W}: A3 Hoàn tác → dòng trở lại`);
      await pg.getByRole('button', { name: 'Đóng (để sau)' }).click(); await w(1500);
      ok((await sugB()).some((x) => x.pid === 'keo' && x.no === pn1), `${W}: để sau → máy chủ giữ dòng keo ${pn1}`);
      st = 'A2 nhập lần 2';
      await recv(800000);
      const pn2 = (await pg.locator('[data-testid=pn-sug] tr[data-sr]').first().getByTestId('sg-src').innerText()).match(/PN\d+/)?.[0];
      await pg.getByRole('button', { name: 'Đóng (để sau)' }).click(); await w(1500);
      const sb = (await sugB()).filter((x) => x.pid === 'keo');
      ok(sb.length === 1 && sb[0].no === pn2 && sb[0].rep === pn1, `${W}: A2 mỗi hàng một dòng: ${sb.map((x) => x.no + (x.rep ? ' thay ' + x.rep : '')).join(', ')}`);
      await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await pg.evaluate(() => { location.hash = '#/mua-hang?sug=1'; }); await w(1500);
      ok(/thay dòng/.test(await pg.locator('[data-testid=sg-src]').first().innerText().catch(() => '')), `${W}: A2 hộp gợi ý ghi "thay dòng ${pn1}"`);
      await esc();
      st = 'A2 sửa hồ sơ';
      await pg.evaluate(() => { location.hash = '#/hang-hoa?ed=keo'; }); await pg.waitForSelector('#e-base'); await w(500);
      await pg.fill('#e-base', '31000'); await kb.press('Control+Enter'); await w(2500);
      ok(!(await sugB()).some((x) => x.pid === 'keo'), `${W}: A2 sửa giá lẻ keo trong hồ sơ → gợi ý của keo tự bỏ`);
      st = 'D1 NCC mới';
      await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await pg.waitForSelector('[role=tab]'); await w(600);
      await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w(500);
      await pg.getByTestId('sup-new').click(); await w(300);
      ok(await pg.locator('[data-modal] #ns-name').isVisible(), `${W}: D1 NCC mới mở hộp riêng`);
      const N2 = `NCC Hộp ${T}`;
      await pg.fill('#ns-name', N2); await pg.fill('#ns-ct', 'anh Tâm'); await pg.fill('#ns-addr', '12 Hùng Vương'); await pg.getByTestId('ns-ok').click(); await w(1500);
      const s2 = (await call('GET', 'purchase')).sup.find((x) => x.name === N2);
      ok(s2?.contact === 'anh Tâm' && s2?.addr === '12 Hùng Vương', `${W}: D1 máy chủ có NCC mới + người liên hệ + địa chỉ`);
      st = 'D2 hồ sơ';
      ok(await pg.locator('#nf-contact').isDisabled() && await pg.getByTestId('sup-ed').isVisible(), `${W}: D2 hồ sơ chỉ xem (ô khoá) + nút Sửa`);
      await pg.getByTestId('sup-ed').click(); await w(200);
      await pg.fill('#nf-contact', 'chị Lan'); await pg.fill('#nf-addr', '34 Lê Lợi'); await w(300);
      ok((await call('GET', 'purchase')).sup.find((x) => x.id === s2.id)?.contact === 'anh Tâm', `${W}: D2 rời ô chưa lưu (không tự lưu)`);
      await kb.press('Control+Enter'); await w(1200);
      const s3 = (await call('GET', 'purchase')).sup.find((x) => x.id === s2.id);
      ok(s3.contact === 'chị Lan' && s3.addr === '34 Lê Lợi' && await pg.locator('#nf-contact').isDisabled(), `${W}: D2 LƯU một lần ghi cả 2 ô, về chế độ xem`);
    } else {
      st = 'điện thoại';
      await pg.evaluate(() => { location.hash = '#/mua-hang?sug=1'; }); await w(1500);
      const card = pg.locator('[data-sc]').first();
      if (await card.count()) {
        const b = await card.getByTestId('sg-drop').boundingBox();
        ok(b && b.height >= 44 && b.width >= 44, `${W}: thẻ gợi ý có nút Bỏ ${Math.round(b?.width ?? 0)}×${Math.round(b?.height ?? 0)}`);
        await pg.getByTestId('sg-dropall').click(); await pg.getByTestId('sure-y').click(); await w(1500);
        ok(!(await sugB()).length, `${W}: Bỏ tất cả → máy chủ hết gợi ý`);
        ok(await noX(), `${W}: hộp gợi ý không tràn ngang`);
      } else ok(false, `${W}: không mở được hộp gợi ý`);
      await esc();
      await pg.evaluate(() => { location.hash = '#/mua-hang'; }); await pg.waitForSelector('[role=tab]'); await w(600);
      await pg.getByRole('tab', { name: /Nhà cung cấp/ }).click(); await w(500);
      await pg.getByTestId('sup-new').click(); await w(400);
      ok(await pg.locator('[data-modal] #ns-ct').isVisible() && await noX(), `${W}: D1 hộp NCC mới (liên hệ, địa chỉ) không tràn`);
      await esc();
    }
    ok(await noX(), `${W}: không tràn ngang`);
  } catch (e) { ok(false, `${W} ${st}: lỗi ${e.message.split('\n')[0]}`); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/mhg-err-${W}.png` }).catch(() => {}); }
  await ctx.close();
}
void sid;
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'mhg-real: ALL PASS');
process.exit(fail ? 1 : 0);
