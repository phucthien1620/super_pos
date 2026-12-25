/* GH Gộp hàng G1 ("đồng ý GH-1…GH-4", wireframe gop-hang.html), dữ liệu giả, 1440 · 390:
   chọn hàng lẻ + Ống PVC Bình Minh → Gộp hàng (Alt+G) kiểu A: máy đoán loại, loại mới / có sẵn, giá trị mới, trùng, chặn đơn vị → bỏ hàng bị chặn
   → xem trước → PIN → tồn / vốn / mã vạch, hàng cũ Lưu trữ + hồ sơ "đã gộp vào" · Hoàn tác (thông báo) · B hàng nhiều loại mới · C gộp trùng · giỏ mẫu cũ theo hàng đích. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
const LONE = [['l1', 'Ống BM phi 27 dày 2.0', 61000, 12, 45000, '8931000270201'], ['l2', 'Ống Bình Minh 27x2.0', 60000, 5, 44000, ''], ['l3', 'Ống BM 21 dày 1.6', 39000, 16, 28000, ''],
  ['l6', 'Ống BM phi 49 (hộp)', 450000, 2, 330000, '', 'hộp'], ['b0', 'Bạc đạn 6200', 21000, 20, 14000, '', 'vòng'], ['b1', 'Bạc đạn 6201', 23000, 15, 15500, '', 'vòng'],
  ['k2', 'Keo dán ống PVC loại 2', 25000, 6, 17800, '8931000100002', 'lon']];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const w = (t = 300) => pg.waitForTimeout(t), kb = pg.keyboard, ev = (f, a) => pg.evaluate(f, a), txt = (s) => pg.locator(s).first().innerText();
  const P = (id) => ev((i) => { const p = window.__spos.products.find((x) => x.id === i); return p && JSON.parse(JSON.stringify(p)); }, id);
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const pick = async (q, ids) => { await pg.fill('#q', q); await w(400); for (const id of ids) await pg.locator(`#sp-t tr[data-id="${id}"]:not([data-vid]) input[type=checkbox]`).first().check(); await w(200); };
  const pin = async () => { await pg.waitForSelector('#pin-in'); await pg.fill('#pin-in', '1234'); await kb.press('Enter'); await w(600); };
  const row = (id) => txt(`[data-testid=g-match] tr[data-row="${id}"]`);
  try {
    await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
    await ev((ls) => { const ps = window.__spos.products, base = ps.find((p) => p.id === 'keo');
      for (const [id, name, b, st, c, bar, u] of ls) { const x = JSON.parse(JSON.stringify(base)); delete x.pour; delete x.small; Object.assign(x, { id, code: id.toUpperCase(), name, alias: '', spec: '', cat: id[0] === 'l' ? 'dn-ong' : id[0] === 'k' ? base.cat : 'oc-inox',
        base: b, stock: st, costFix: c, costMode: 'cd', units: [{ n: u || 'cây', f: 1 }], saleUnit: u || 'cây', buyUnit: u || 'cây', barcode: bar, bars: bar ? [{ c: bar, u: u || 'cây', k: '', src: 'hang' }] : [], st: 'ban', variants: undefined, gp: {}, cut: null }); ps.push(x); }
      /* giỏ mẫu lưu ở máy có hàng l1 (sẽ gộp) */
      localStorage.setItem('spos.tpl.v1', JSON.stringify([{ id: 't1', name: 'Mẫu ống', note: '', scope: 'chung', by: 'Chủ', used: 0, lines: [{ pid: 'l1', vid: null, unit: 'cây', qty: 3 }] }]));
    }, LONE);
    await ev(() => { location.hash = '#/hang-hoa'; }); await w(900);
    await pick('ong', ['ong', 'l1', 'l2', 'l3', 'l6']);
    ok(await pg.locator('#sel-gop').isVisible(), 'chọn 5 hàng → thanh hàng đã chọn có "Gộp hàng… · Alt+G"');
    await pg.fill('#q', ''); await w(200);
    await ev(() => document.activeElement?.blur()); await kb.press('Alt+g'); await w(500);
    ok((await pg.locator('[data-kind=A][aria-checked=true]').count()) === 1 && /Ống PVC Bình Minh/.test(await pg.inputValue('#g-tgt')), 'Alt+G: popup Gộp hàng, kiểu A, đích Ống PVC Bình Minh (hàng nhiều loại đã chọn)');
    await pg.click('#g-next'); await w(500);
    ok(/Ø27\/2\.0|27\/2\.0/.test(await row('l1')) && /loại mới/.test(await row('l1')) && /giá trị mới Độ dày \(mm\) 2\.0/.test(await row('l1')), 'máy đoán l1 → Ø27/2.0 loại mới, + giá trị mới Độ dày 2.0');
    ok(/gộp trùng, cộng tồn/.test(await row('l2')), 'l2 cùng loại → ⚠ gộp trùng, cộng tồn');
    ok(/có sẵn · tồn 64/.test(await row('l3')) && (await pg.locator('[data-price=l3]').count()) === 1, 'l3 → Ø21/1.6 có sẵn (tồn 64): chọn giữ giá đích / lấy giá nguồn');
    ok(/Chặn: đơn vị "hộp"/.test(await row('l6')) && await pg.locator('#g-next').isDisabled(), 'l6 đơn vị hộp → Chặn, nút Tiếp khoá');
    await pg.click('#g-drop'); await w(300);
    ok((await pg.locator('[data-testid=g-match] tbody tr').count()) === 3 && !(await pg.locator('#g-next').isDisabled()), 'Bỏ các hàng bị chặn → còn 3, Tiếp mở');
    await pg.selectOption('[data-price=l3]', 'src'); await w(200);
    await pg.click('#g-next'); await w(400);
    const will = await txt('[data-testid=g-will]');
    ok(/1 loại mới/.test(will) && /chuyển tồn 33/.test(will) && /1 mã vạch/.test(will) && /3 hàng cũ thành Lưu trữ/.test(will) && /giữ nguyên/.test(will), 'xem trước: 1 loại mới, chuyển tồn 33, 1 mã vạch, 3 hàng Lưu trữ, chứng từ giữ nguyên');
    await pg.click('#g-ok'); await pin();
    ok(/Đã gộp 3 hàng vào Ống PVC Bình Minh · phiếu GH-0001/.test(await toast()), 'PIN → "Đã gộp 3 hàng … phiếu GH-0001" (có Hoàn tác)');
    let o = await P('ong');
    ok(o.variants.stock['27-2.0'] === 17 && o.variants.stock['21-1.6'] === 80 && o.variants.price['21-1.6'] === 39000 && o.variants.attrs[1].values.includes('2.0'), 'Ống PVC Bình Minh: Ø27/2.0 tồn 17, Ø21/1.6 tồn 80 + giá lấy nguồn 39.000, Độ dày có 2.0');
    ok(Math.abs(o.variants.cost['27-2.0'] - (45000 * 12 + 44000 * 5) / 17) < 0.5 && (o.bars ?? []).some((b) => b.c === '8931000270201' && b.k === '27-2.0'), 'vốn Ø27/2.0 bình quân theo tồn · mã vạch l1 sang loại Ø27/2.0');
    const l1 = await P('l1');
    ok(l1.st === 'luu' && l1.merged?.pid === 'ong' && l1.merged.k === '27-2.0' && l1.stock === 0, 'l1: Lưu trữ, đã gộp vào ong 27-2.0, tồn 0');
    /* hồ sơ hàng cũ */
    await pg.locator('[data-testid=sp-st] button', { hasText: 'Lưu trữ' }).click(); await w(400);
    await pg.locator('#sp-t tr[data-id=l1] input[data-f=name]').focus(); await kb.press('Alt+e'); await w(800);
    ok(/Lưu trữ · đã gộp vào\s+Ống PVC Bình Minh/.test(await txt('[data-testid=e-merged]')) && /GH-0001/.test(await txt('[data-testid=e-merged]')), 'hồ sơ hàng cũ: "Lưu trữ · đã gộp vào Ống PVC Bình Minh Ø27/2.0 (GH-0001)" + Mở hàng đích');
    await kb.press('Escape'); await w(600);
    /* giỏ mẫu cũ theo hàng đích */
    await ev(() => { location.hash = '#/'; }); await w(900);
    await ev(() => document.activeElement?.blur()); await kb.press('Alt+k'); await w(500);
    await pg.getByTestId('t-add').click(); await w(600);
    const cart = await ev(() => [...document.querySelectorAll('[data-testid=line]')].map((x) => x.textContent).join(' | '));
    ok(/Ống PVC Bình Minh/.test(cart) && /27\/2\.0/.test(cart), 'giỏ mẫu lưu hàng đã gộp → dòng giỏ là Ống PVC Bình Minh Ø27/2.0 ' + cart.slice(0, 60));
    while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    /* hoàn tác */
    await ev(() => { location.hash = '#/hang-hoa'; }); await w(900);
    await pick('bac dan', ['b0', 'b1']); await pg.click('#sel-gop'); await w(500);
    ok((await pg.locator('[data-kind=B][aria-checked=true]').count()) === 1 && /Bạc đạn/.test(await pg.inputValue('#g-name')), 'chỉ hàng lẻ → kiểu B, tên gợi ý "Bạc đạn"');
    await pg.fill('#g-name', 'Bạc đạn 62xx'); await pg.click('#g-next'); await w(400);
    ok((await ev(() => [...document.querySelectorAll('[data-testid=g-match] input[data-f=b]')].map((x) => x.value).join(','))) === '6200,6201', 'B: giá trị loại lấy phần riêng của tên (6200, 6201)');
    await pg.click('#g-next'); await w(300); await pg.click('#g-ok'); await pin();
    const nb = await ev(() => JSON.parse(JSON.stringify(window.__spos.products.find((p) => p.name === 'Bạc đạn 62xx') ?? null)));
    ok(nb && nb.variants.stock['6200'] === 20 && nb.variants.stock['6201'] === 15 && (await P('b0')).st === 'luu', 'B xong: hàng mới Bạc đạn 62xx (6200 tồn 20, 6201 tồn 15), hàng cũ Lưu trữ');
    /* Hoàn tác từ thông báo */
    await pg.locator('[role=status] button', { hasText: 'Hoàn tác' }).first().click(); await pin();
    ok(/Đã hoàn tác GH-0002/.test(await toast()) && (await P('b0')).st === 'ban' && !(await ev(() => window.__spos.products.some((p) => p.name === 'Bạc đạn 62xx'))), 'Hoàn tác (PIN): b0 bán lại, hàng mới bỏ');
    /* C gộp trùng */
    await pick('keo dan ong', ['keo', 'k2']); await pg.click('#sel-gop'); await w(400);
    await pg.click('[data-kind=C]'); await w(200);
    ok(await pg.isChecked('input[name=g-keep][value=keo]'), 'C: chọn hàng giữ lại (mặc định hàng đầu: Keo dán ống PVC)');
    const k0 = (await P('keo')).stock;
    await pg.click('#g-next'); await w(300); await pg.click('#g-next'); await w(300);
    ok(/1 hàng cũ thành Lưu trữ/.test(await txt('[data-testid=g-will]')) && /hàng giữ lại/.test(await txt('[data-testid=g-will]')), 'C xem trước: 1 hàng Lưu trữ, mã vạch sang hàng giữ lại');
    await pg.click('#g-ok'); await pin();
    const k = await P('keo');
    ok(k.stock === k0 + 6 && (k.bars ?? []).some((b) => b.c === '8931000100002') && (await P('k2')).st === 'luu', `C xong: Keo tồn ${k0} + 6, mã vạch k2 sang Keo, k2 Lưu trữ`);
    await pg.fill('#q', ''); await w(200);
    ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  } catch (e) { ok(false, 'lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + `/gop-${W}.png` }).catch(() => {}); }
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
