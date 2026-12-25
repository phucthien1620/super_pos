/* BC-1 trên MÁY CHỦ THẬT ("đồng ý BC-1C1…C5", wireframe bo-cuc-1.html · t113):
   C1 Hàng hoá điện thoại: tìm + Lọc (số) + ⋯, nhãn lọc bỏ được, dòng gọn bấm mở hồ sơ, Chọn + thanh dưới, xem dạng bảng (máy nhớ) · máy tính giữ bảng
   C2 Mua hàng / Báo giá điện thoại cùng khung · C3 hộp thoại: ô cùng hàng thẳng nhau, không tràn · C4 chữ quan trọng kèm chữ (không chỉ màu) */
import { chromium } from 'playwright';
import { asUser, BASE, selAct } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, iso = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
/* ô nhập cùng hàng (khung nhãn cùng đỉnh) phải cùng đỉnh */
const MIS = (root) => {
  const box = root ? document.querySelector(root) : [...document.querySelectorAll('[data-modal]')].pop(); if (!box) return ['(không thấy ' + (root ?? 'hộp') + ')'];
  const ins = [...box.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea')].filter((x) => x.offsetParent && x.getBoundingClientRect().width > 0 && !x.closest('table'));
  const g = {}, out = [];
  for (const x of ins) { const wr = x.closest('label') ?? x.parentElement, t = Math.round(wr.getBoundingClientRect().top); (g[t] ??= new Map()).set(wr, x); }
  for (const k in g) { const a = [...g[k]]; if (a.length < 2) continue; const ts = a.map(([, x]) => Math.round(x.getBoundingClientRect().top)); if (Math.max(...ts) - Math.min(...ts) > 2) out.push(a.map(([w]) => w.textContent.trim().slice(0, 24)).join(' | ') + ' → ' + ts.join(',')); }
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('TRÀN TRANG');
  /* C4: một nút chính mỗi hộp · chữ đủ tương phản 4,5:1 (chữ < 18px, bỏ qua nút / ô đang tắt) */
  if (!root) { const p = [...box.querySelectorAll(".btn.pri:not(:is([aria-pressed=true],[aria-checked=true],[aria-selected=true],[aria-expanded=true],[aria-current]))")].filter((b) => b.offsetParent && !b.disabled); if (p.length > 1) out.push('NHIỀU NÚT CHÍNH: ' + p.map((b) => b.innerText.trim().slice(0, 20)).join(' / ')); }
  const rgb = (c) => { const n = (c.match(/[\d.]+/g) ?? []).map(Number); return c.startsWith('color(') ? n.map((v, i) => (i < 3 ? v * 255 : v)) : n; }, lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bgOf = (e) => { for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c.length === 3 || (c.length === 4 && c[3] > 0.9)) return c.slice(0, 3); } return [255, 255, 255]; };
  const low = new Set();
  for (const e of box.querySelectorAll('*')) {
    if (!e.offsetParent || e.closest(':disabled,[aria-disabled=true],[data-modal] ~ *') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const cs = getComputedStyle(e); if (parseFloat(cs.fontSize) >= 18.6 || +cs.opacity < 1) continue;
    const a = lum(rgb(cs.color).slice(0, 3)), b = lum(bgOf(e)), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (r < 4.5) low.add(e.textContent.trim().slice(0, 18) + ' ' + r.toFixed(1));
  }
  if (low.size) out.push('CHỮ MỜ: ' + [...low].slice(0, 6).join(' / '));
  if ([...box.querySelectorAll('*')].some((e) => e.offsetParent && getComputedStyle(e).overflowX === 'visible' && e.scrollWidth > e.clientWidth + 2 && !e.closest('.overflow-x-auto,.overflow-auto,table,[data-scroll]'))) out.push('TRÀN TRONG HỘP');
  return out;
};
const cid = 'cbc1' + T;
await call('POST', 'sales/customers', { id: cid, name: 'Khách BC1 KH ' + T, type: 'than', member: false, group: 'Lẻ', phone: '0907 31' + String(T).padStart(5, '0').slice(-4), limit: 500000 });
const sc = await call('POST', 'svc/sc', { name: 'Khách BC1 ' + T, phone: '0918 ' + String(T).padStart(6, '0').slice(0, 3) + ' ' + String(T).slice(-3).padStart(3, '0'), hen: iso(3),
  items: [{ name: 'Máy khoan BC1 ' + T, kind: 'sc', tt: 'Trầy', ke: 'K1' }, { name: 'Máy mài BC1 ' + T, kind: 'sc', tt: 'Cũ', ke: 'K2' }] });
await call('POST', `svc/sc/${sc.no}/step`, { i: 0, a: 'kiem' });
for (const x of [{ a: 'kiem' }, { a: 'bg', cong: 100000, lk: [] }, { a: 'dong', who: '' }]) await call('POST', `svc/sc/${sc.no}/step`, { i: 1, ...x });
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ph = W < 800, ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message));
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const txt = (s) => pg.locator(s).first().innerText().catch(() => '');
  const mis = async (n, root) => { const r = await pg.evaluate(MIS, root); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/bc1-${W}-${n.replace(/\W+/g, '_')}.png` }); ok(!r.length, `${W}: ${n}: ô thẳng hàng, không tràn, 1 nút chính, chữ đủ đậm${r.length ? ' · ' + r.join(' ; ') : ''}`); };
  const go = async (h) => { await pg.evaluate((h) => { location.hash = h; }, h); await w(1200); await esc(); };
  try {
    await pg.goto(BASE + '#/hang-hoa'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1800); await esc();
    /* C1 */
    if (!ph) ok(await pg.locator('#sp-t').count() === 1 && await pg.locator('#f-cat').isVisible() && !(await pg.locator('#b-lo').count()), `${W}: máy tính giữ bảng sửa nhanh + hàng lọc như cũ`);
    else {
      ok(!(await pg.locator('#sp-t').count()) && await pg.locator('#sp-l').isVisible(), `${W}: điện thoại: danh sách gọn thay bảng`);
      const hs = await pg.$$eval('#sp-l > button', (a) => a.slice(0, 12).map((x) => x.getBoundingClientRect().height));
      ok(hs.length > 0 && hs.every((h) => h >= 60 && h <= 84), `${W}: mỗi dòng 64–80px (${hs.map(Math.round).join(',')})`);
      ok(await pg.evaluate(() => { const l = document.querySelector('#sp-l').getBoundingClientRect(); return l.top < 260; }), `${W}: dòng hàng đầu tiên ở nửa trên màn hình`);
      const n0 = +(await txt('[data-testid=lo-cnt]')).split(' ')[0];
      await pg.click('#b-lo'); await w();
      ok(await pg.evaluate(() => document.activeElement?.getAttribute('aria-checked') === 'true'), `${W}: mở Lọc: con trỏ ở trạng thái đang chọn`);
      await pg.click('[data-st=low]'); await w(300);
      const nl = +(/XEM (\d+)/.exec(await txt('[data-testid=lo-ok]'))?.[1] ?? -1);
      ok(nl >= 0 && nl < n0, `${W}: Sắp hết: nút XEM ghi ${nl} hàng (tất cả ${n0})`);
      await kb.press('Escape'); await w(300);
      ok(await pg.evaluate(() => document.activeElement?.id === 'b-lo') && await txt('[data-testid=lo-n]') === '1', `${W}: Esc đóng, con trỏ về Lọc, nút ghi 1`);
      ok(/Sắp hết/.test(await txt('[data-testid=lo-tags]')), `${W}: nhãn lọc đang bật`);
      if (nl) ok(/sắp hết/.test(await txt('#sp-l')), `${W}: sắp hết ghi chữ, không chỉ màu`);
      await pg.click('[data-rm=st]'); await w(300);
      ok(+(await txt('[data-testid=lo-cnt]')).split(' ')[0] === n0 && !(await pg.locator('[data-testid=lo-tags]').count()), `${W}: bấm × bỏ lọc, về ${n0} hàng`);
      await pg.focus('#q'); await kb.press('Alt+l'); await w(300);
      ok(await pg.locator('[data-modal]').count() === 1, `${W}: Alt+L mở Lọc`); await esc();
      await pg.click('#b-pick'); await w(200);
      ok(await pg.locator('#sel-price').isDisabled(), `${W}: Chọn: thanh dưới, nút mờ khi chưa chọn`);
      await pg.locator('#sp-l > button').nth(0).click(); await pg.locator('#sp-l > button').nth(1).click(); await w(200);
      ok(/^2 hàng/.test(await txt('[data-testid=sel-n]')), `${W}: chọn 2 hàng`);
      ok(await pg.evaluate(() => { const s = document.querySelector('#selbar').getBoundingClientRect(); return s.bottom <= innerHeight + 1 && s.top > innerHeight / 2; }), `${W}: thanh chọn nằm dưới cùng`);
      await pg.getByTestId('sel-act').click(); await w(200);
      ok(await pg.evaluate(() => { const b = document.querySelector('[data-drop]').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight + 1 && b.left >= 0 && b.right <= innerWidth + 1; }), `${W}: Thao tác ▾ là tấm dưới đáy, không ra ngoài màn hình (HHO-2)`);
      await pg.click('#sel-min'); await w(400); await mis('hộp Tồn tối thiểu'); await esc();
      await pg.click('#sel-x'); await w(300);
      ok(await pg.locator('#selbar').isHidden() && await pg.evaluate(() => document.activeElement?.id === 'b-pick'), `${W}: Bỏ chọn: ẩn thanh, con trỏ về Chọn`);
      const nm = await pg.locator('#sp-l > button').first().innerText(); /* chữ cả dòng (ô ảnh hiện chữ viết tắt trước tên) */
      await pg.locator('#sp-l > button').first().click(); await w(1000);
      ok(await pg.locator('#e-save').isVisible() && nm.includes((await pg.inputValue('#e-name').catch(() => '')).trim() || '\u0000'), `${W}: bấm dòng mở hồ sơ hàng`);
      await kb.press('Escape'); await w(800);
      await pg.click('#b-tools'); await w(300);
      ok(/Xem dạng bảng/.test(await txt('[data-modal]')), `${W}: ⋯ có công cụ + xem dạng bảng (Combo mới ở ▾ cạnh Hàng mới, HHX-1)`);
      await pg.click('[data-testid=t-al]'); await w(300);
      ok(await pg.evaluate(() => JSON.parse(localStorage.getItem('spos.hh.al'))), `${W}: bật tên phụ, máy nhớ`);
      await pg.click('#b-tools'); await w(300); await pg.click('[data-testid=v-bang]'); await w(500);
      ok(await pg.locator('#sp-t').count() === 1, `${W}: xem dạng bảng (sửa nhanh)`);
      await pg.reload(); await w(1800); await esc();
      ok(await pg.locator('#sp-t').count() === 1, `${W}: tải lại vẫn dạng bảng (máy nhớ)`);
      await pg.click('#b-more'); await w(200); await pg.click('[data-testid=v-ds]'); await w(500);
      ok(await pg.locator('#sp-l').count() === 1, `${W}: ⋯ › Xem dạng danh sách gọn`);
    }
    /* C2 */
    for (const [h, n] of [['#/mua-hang', 'Mua hàng'], ['#/bao-gia', 'Báo giá']]) {
      await go(h);
      if (ph) {
        ok(await pg.locator('#b-lo').isVisible() && !(await pg.locator('[role=radiogroup][aria-label=Lọc]').count()), `${W}: ${n}: ô tìm + Lọc, nút lọc không chiếm màn`);
        await pg.click('#b-lo'); await w(300);
        const r = pg.locator('[data-modal] [role=radio]').nth(1), rt = (await r.innerText()).trim();
        await r.click(); await w(300); await esc();
        ok((await txt('[data-testid=lo-tags]')).includes(rt.replace(/\s*\(\d+\)$/, '').split('\n')[0]), `${W}: ${n}: chọn "${rt}" → nhãn lọc`);
        await pg.click('[data-rm=f]'); await w(300);
      } else ok(!(await pg.locator('#b-lo').count()) && await pg.locator('[role=radiogroup][aria-label=Lọc]').isVisible(), `${W}: ${n}: máy tính giữ hàng lọc như cũ`);
      ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${W}: ${n}: không tràn ngang`);
    }
    /* C3: hộp thoại */
    await go('#/');
    await pg.fill('#q', 'KEO-100'); await kb.press('Enter'); await w(500);
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(900); await mis('Thanh toán'); await esc();
    await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+d'); await w(600);
    if (await pg.locator('[data-modal]').count()) await mis('Thu nợ'); await esc();
    await go('#/doi-tac?kh=' + cid); await w(600); await mis('Hồ sơ khách hàng', 'body');
    await go('#/mua-hang'); await pg.evaluate(() => document.activeElement?.blur()); await kb.press('n'); await w(900);
    if (await pg.getByRole('button', { name: 'LẬP MỚI' }).count()) { await mis('Có nháp: Tiếp tục / Lập mới'); await pg.getByRole('button', { name: 'LẬP MỚI' }).click(); await w(900); } /* nháp của bộ trước */
    await mis('Nhập hàng');
    await esc();
    await go('#/dich-vu'); await pg.click('#sc-new'); await w(600); await mis('Tiếp nhận sửa / BH'); await esc();
    await go('#/dich-vu?sc=' + sc.no); await pg.reload(); await w(1800); await esc();
    const it = (i, s) => pg.locator(`[data-it="${sc.no}-${i}"] ${s}`);
    await it(1, '[data-go=bg]').click(); await w(500); await mis('Báo giá sửa', `[data-it="${sc.no}-1"]`);
    await it(2, '[data-go=gui]').click(); await w(500); await mis('Gửi thợ ngoài', '[data-testid=g-form]');
    await go('#/cai-dat?m=svc'); await w(600); await mis('Mẫu in › Dịch vụ', 'main');
    await go('#/hang-hoa');
    await (ph ? pg.locator('#sp-l > button').first() : pg.locator('#sp-t tbody tr[data-id] button[aria-label^="Mở hồ sơ"]').first()).click(); await w(1200);
    await mis('Hồ sơ hàng', 'body'); await kb.press('Escape'); await w(800); await esc();
    if (!ph) {
      await pg.locator('#sp-t tbody input[type=checkbox]').nth(0).check(); await pg.locator('#sp-t tbody input[type=checkbox]').nth(1).check(); await w(200);
      for (const [b, n] of [['#sel-price', 'Đổi giá lẻ'], ['#sel-gp', 'Giá nhóm'], ['#sel-war', 'Đặt bảo hành'], ['#sel-min', 'Tồn tối thiểu']]) {
        await selAct(pg, b.slice(1)); await w(500); await mis(n); await esc();
      }
    }
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n').slice(0, 4).join(' | ')}`); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `bc1-real: ${fail} FAIL` : 'bc1-real: ALL PASS');
process.exit(fail ? 1 : 0);
