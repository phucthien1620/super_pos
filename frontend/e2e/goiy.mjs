/* GH G2 Gợi ý sắp xếp ("đồng ý GH2-1…GH2-4", wireframe gop-hang.html mục 3), dữ liệu giả, 1440 · 390:
   Hàng hoá › Gợi ý sắp xếp (n) · Alt+S → thẻ A / B / C / Chuẩn cách viết · Đồng ý mở popup Gộp điền sẵn → gộp, thẻ mất · Bỏ qua nhớ + Hiện lại
   · Xem đổi tên (bỏ tick) → đổi tên + Hoàn tác. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
const LONE = [['g1', 'Ống BM phi 34 dày 2.0', 'dn-ong', 'cây'], ['b0', 'Bạc đạn 6200', 'oc-inox', 'vòng'], ['b1', 'Bạc đạn 6201', 'oc-inox', 'vòng'],
  ['k9', 'Keo dán ống', 'dn-van', 'lon'], ['c1', 'Co D21 Tiền Phong', 'dn-ong', 'cái'], ['c2', 'Khóa nước tay gạt', 'dn-van', 'cái']];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const w = (t = 300) => pg.waitForTimeout(t), kb = pg.keyboard, ev = (f, a) => pg.evaluate(f, a), txt = (s) => pg.locator(s).first().innerText();
  const P = (id) => ev((i) => { const p = window.__spos.products.find((x) => x.id === i); return p && JSON.parse(JSON.stringify(p)); }, id);
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const card = (t, id) => pg.locator(`[data-sug=${t}][data-ids*="${id}"]`);
  const pin = async () => { await pg.waitForSelector('#pin-in'); await pg.fill('#pin-in', '1234'); await kb.press('Enter'); await w(600); };
  try {
    await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
    await ev((ls) => { const ps = window.__spos.products, base = ps.find((p) => p.id === 'keo');
      for (const [id, name, cat, u] of ls) { const x = JSON.parse(JSON.stringify(base)); delete x.pour; delete x.small; Object.assign(x, { id, code: id.toUpperCase(), name, alias: '', spec: '', cat,
        base: 30000, stock: 4, costFix: 20000, costMode: 'cd', units: [{ n: u, f: 1 }], saleUnit: u, buyUnit: u, barcode: '', bars: [], st: 'ban', variants: undefined, gp: {}, cut: null }); ps.push(x); } }, LONE);
    await ev(() => { location.hash = '#/hang-hoa'; }); await w(900);
    ok((await pg.click('#b-more'), await pg.waitForTimeout(200), /Gợi ý sắp xếp \(\d+\)/.test(await pg.locator('#b-sug').innerText())), 'Hàng hoá: nút "Gợi ý sắp xếp (n)" (Chủ)'); await pg.click('#b-more'); await w(200);
    await ev(() => document.activeElement?.blur()); await kb.press('Alt+s'); await w(500);
    ok(await pg.getByTestId('sug').isVisible() && !(await pg.locator('#sp-t').count()), 'Alt+S: danh sách thẻ gợi ý thay bảng hàng');
    ok(/Gộp vào hàng nhiều loại/.test(await card('A', 'g1').innerText()) && /Ống PVC Bình Minh/.test(await card('A', 'g1').innerText()), 'thẻ A: "Ống BM phi 34 dày 2.0" giống Ống PVC Bình Minh');
    ok(/Thành hàng nhiều loại mới/.test(await card('B', 'b0').innerText()), 'thẻ B: Bạc đạn 6200, 6201 thành hàng nhiều loại mới');
    ok(/Nghi trùng/.test(await card('C', 'k9').innerText()) && /Keo dán ống PVC/.test(await card('C', 'k9').innerText()), 'thẻ C: "Keo dán ống" nghi trùng "Keo dán ống PVC"');
    ok(/Chuẩn cách viết/.test(await card('ren', 'c1').innerText()), 'thẻ Chuẩn cách viết có "Co D21 Tiền Phong"');
    /* B: Đồng ý → popup điền sẵn, đóng không gộp */
    await card('B', 'b0').locator('[data-act=ok]').click(); await w(500);
    ok((await pg.locator('[data-kind=B][aria-checked=true]').count()) === 1 && (await pg.inputValue('#g-name')) === 'Bạc đạn', 'Đồng ý B → popup Gộp kiểu B, tên "Bạc đạn" điền sẵn');
    await pg.click('#g-next'); await w(400);
    ok((await ev(() => [...document.querySelectorAll('[data-testid=g-match] input[data-f=b]')].map((x) => x.value).join(','))) === '6200,6201', 'B: giá trị loại điền sẵn 6200, 6201');
    await kb.press('Escape'); await w(300); if (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(300); }
    /* Bỏ qua nhớ + Hiện lại */
    await card('B', 'b0').locator('[data-act=skip]').click(); await w(400);
    ok(!(await card('B', 'b0').count()) && /Hiện lại 1 gợi ý/.test(await txt('#sug-reset')), 'Bỏ qua → thẻ mất, "Hiện lại 1 gợi ý đã bỏ qua"');
    await pg.click('#sug-reset'); await w(400);
    ok(await card('B', 'b0').count() === 1, 'Hiện lại → thẻ B về');
    /* A: Đồng ý → gộp thật */
    await card('A', 'g1').locator('[data-act=ok]').click(); await w(500);
    ok((await pg.locator('[data-kind=A][aria-checked=true]').count()) === 1 && /Ống PVC Bình Minh/.test(await pg.inputValue('#g-tgt')), 'Đồng ý A → popup Gộp kiểu A, đích Ống PVC Bình Minh');
    await pg.click('#g-next'); await w(500);
    ok(/34/.test(await txt('[data-testid=g-match] tr[data-row=g1]')) && /loại mới/.test(await txt('[data-testid=g-match] tr[data-row=g1]')), 'máy đoán Ø34 · loại mới');
    await pg.click('#g-next'); await w(300); await pg.click('#g-ok'); await pin();
    ok(/Đã gộp 1 hàng vào Ống PVC Bình Minh/.test(await toast()) && (await P('g1')).st === 'luu' && !(await card('A', 'g1').count()), 'PIN → gộp xong, thẻ A mất khỏi danh sách');
    /* Chuẩn cách viết: bỏ tick 1 hàng, đổi tên + hoàn tác */
    await card('ren', 'c1').locator('[data-act=ok]').click(); await w(400);
    ok(/Co Ø21 Tiền Phong/.test(await txt('[data-testid=ren-t] tr[data-ren=c1]')) && /Khoá nước tay gạt/.test(await txt('[data-testid=ren-t] tr[data-ren=c2]')), 'Xem đổi tên: cũ → mới (Ø21, khoá)');
    await pg.locator('[data-testid=ren-t] tr[data-ren=c2] input[type=checkbox]').uncheck(); await w(200);
    await kb.press('Control+s'); await w(500);
    ok((await P('c1')).name === 'Co Ø21 Tiền Phong' && (await P('c2')).name === 'Khóa nước tay gạt' && /Đã đổi tên 1 hàng/.test(await toast()), 'Ctrl+S: đổi tên 1 hàng (hàng bỏ tick giữ nguyên)');
    await pg.locator('[role=status] button', { hasText: 'Hoàn tác' }).first().click(); await w(500);
    ok((await P('c1')).name === 'Co D21 Tiền Phong', 'Hoàn tác → tên cũ');
    ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
    await (async () => { if (!(await pg.locator('#b-sug').isVisible())) await pg.click('#b-more'); await pg.click('#b-sug'); })(); await w(300);
    ok(await pg.locator('#sp-t').count() === 1, 'tắt Gợi ý → về bảng hàng');
  } catch (e) { ok(false, 'lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + `/goiy-${W}.png` }).catch(() => {}); }
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
