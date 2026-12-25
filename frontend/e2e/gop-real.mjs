/* GH Gộp hàng G1 với MÁY CHỦ THẬT ("đồng ý GH-1…GH-4"). Chạy qua e2e/real.sh. Chủ 1440 · 390.
   3 hàng lẻ (1 đã bán cho khách) → Ống PVC Bình Minh (kiểu A): máy đoán Ø63 (cỡ không bộ nào khác dùng) (giá trị mới) / Ø21 có sẵn, trùng loại → PIN Chủ → máy chủ: phiếu GH, tồn, mã vạch, hàng cũ Lưu trữ
   · hàng khách từng mua + Sổ chứng từ "→ nay là" (chứng từ không sửa) · tải lại vẫn đúng · Sổ chứng từ › GH › Hoàn tác gộp (PIN) → hàng cũ bán lại. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const P = (o) => ({ alias: '', spec: '', brand: '', cat: 'dn-ong', units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây', warranty: 'Không', gp: {}, floor: 0, ...o });
const A1 = 'gh1-' + T, A2 = 'gh2-' + T, A3 = 'gh3-' + T, BAR = '89310' + String(T).padStart(8, '0');
await call('POST', 'catalog/products', P({ id: A1, code: 'GH1-' + T, name: `Ống BM phi 63 e2e${T}`, base: 70000, costFix: 50000, barcode: BAR }));
await call('POST', 'catalog/products', P({ id: A2, code: 'GH2-' + T, name: `Ống Bình Minh Ø63 e2e${T}`, base: 69000, costFix: 49000 }));
await call('POST', 'catalog/products', P({ id: A3, code: 'GH3-' + T, name: `Ống BM phi 21 e2e${T}`, base: 39000, costFix: 27000 }));
await call('POST', 'inventory/adjust', { why: 'Tồn đầu (e2e gộp)', lines: [{ pid: A1, v: 8 }, { pid: A2, v: 2 }, { pid: A3, v: 5 }] });
const cu = await call('POST', 'sales/customers', { name: 'Khách gộp ' + T, type: 'than', phone: '0903' + String(T).padStart(6, '0'), limit: 0 });
const inv = await call('POST', 'sales/invoices', { uid: 'gh-' + T, cid: cu.id, group: 'Lẻ', lines: [{ pid: A1, vid: null, unit: 'cây', qty: 1, total: 70000 }], need: 70000, pay: { cash: 70000 }, discount: { type: 'vnd', val: 0 } });
const prod = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id);
const ong0 = await prod('ong'), s21 = ong0.variants.stock['21'] ?? 0;
const br = bang(await chromium.launch()), errs = [];
const login = async (pg, who, hash) => {
  const kb = pg.keyboard;
  await pg.goto(BASE + hash); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1200);
  while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await pg.waitForTimeout(200); }
};
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const pg = await (await br.newContext({ viewport: { width: W, height: H } })).newPage(), kb = pg.keyboard, w = (t = 500) => pg.waitForTimeout(t), txt = (s) => pg.locator(s).first().innerText();
  pg.on('pageerror', (e) => errs.push(W + ': ' + e.message)); pg.on('dialog', (d) => d.accept());
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const row = (id) => txt(`[data-testid=g-match] tr[data-row="${id}"]`);
  try {
    await login(pg, 'Chủ', '#/hang-hoa');
    await pg.fill('#q', 'ong'); await w(600);
    for (const id of ['ong', A1, A2, A3]) await pg.locator(`#sp-t tr[data-id="${id}"]:not([data-vid]) input[type=checkbox]`).first().check();
    await pg.fill('#q', ''); await w(300);
    await pg.evaluate(() => document.activeElement?.blur()); await kb.press('Alt+g'); await w(800);
    ok((await pg.locator('[data-kind=A][aria-checked=true]').count()) === 1, W + ' Alt+G: Gộp hàng kiểu A, đích Ống PVC Bình Minh');
    await pg.click('#g-next'); await w(1200);
    ok(/Ø63/.test(await row(A1)) && /loại mới/.test(await row(A1)) && /giá trị mới .*63/.test(await row(A1)), W + ' máy đoán hàng lẻ phi 63 → Ø63 loại mới, + giá trị mới 63');
    ok(/gộp trùng/.test(await row(A2)) && /có sẵn/.test(await row(A3)), W + ' Ø63 thứ hai: gộp trùng · phi 21 → Ø21 có sẵn');
    await pg.click('#g-next'); await w(1200);
    ok(/chuyển tồn 14/.test(await txt('[data-testid=g-will]')), W + ' xem trước: chuyển tồn 14 (7 + 2 + 5; 1 cây đã bán)');
    await pg.click('#g-ok'); await w(800);
    await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(2500);
    const t1 = await toast(), no = (/GH-\d{4}/.exec(t1) || [''])[0];
    ok(!!no && /đã sao lưu trước/.test(t1), W + ' PIN Chủ → máy chủ gộp, phiếu ' + no + ', đã sao lưu trước');
    const o = await prod('ong'), a1 = await prod(A1);
    ok(o.variants.stock['63'] === 9 && o.variants.stock['21'] === s21 + 5 && o.variants.attrs[0].values.includes('63'), W + ' máy chủ: Ø63 tồn 9, Ø21 tồn +5, thuộc tính có 63');
    ok(a1.st === 'luu' && a1.merged?.pid === 'ong' && a1.merged.k === '63' && (o.bars ?? []).some((b) => b.c === BAR && b.k === '63'), W + ' hàng cũ Lưu trữ + đã gộp vào Ø63 · mã vạch sang Ø63');
    const c = (await call('GET', 'sales/customers')).find((x) => x.id === cu.id);
    ok(Object.keys(c.pm ?? {}).includes('ong|63|cây'), W + ' hàng khách từng mua: HĐ cũ của hàng lẻ tính cho Ống PVC Bình Minh Ø63');
    await pg.reload(); await w(1500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); }
    ok((await prod('ong')).variants.stock['63'] === 9, W + ' tải lại: vẫn đúng (máy chủ là gốc, không gửi lại)');
    /* Sổ chứng từ: HĐ cũ "→ nay là", phiếu GH → Hoàn tác gộp */
    await pg.evaluate(() => { location.hash = '#/so-chung-tu'; }); await w(1500);
    const find = async (n) => { await pg.fill('#sc-q', n); await w(1500); await pg.locator('#sc-q').press('Enter'); await w(1000); };
    await find(inv.no);
    ok(/→ nay là Ống PVC Bình Minh 63/.test(await txt('[data-modal]')), W + ' Sổ chứng từ ' + inv.no + ': dòng giữ tên lúc lập + "→ nay là Ống PVC Bình Minh 63"');
    await kb.press('Escape'); await w(400);
    await find(no);
    await pg.click('#gh-undo'); await w(800);
    await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(2500);
    ok(/Đã hoàn tác/.test(await toast()) && (await prod(A1)).st === 'ban' && !(await prod(A1)).merged && (await prod('ong')).variants.stock['63'] === undefined, W + ' Sổ chứng từ › ' + no + ' › Hoàn tác gộp (PIN): hàng cũ bán lại, loại Ø63 bỏ');
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), W + ' không tràn ngang');
  } catch (e) { ok(false, W + ' lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + `/gop-real-${W}.png` }).catch(() => {}); }
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
