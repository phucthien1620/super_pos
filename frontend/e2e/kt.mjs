/* KT Kích thước ("đồng ý KT-1…KT-5", wireframe kich-thuoc.html), dữ liệu giả, 1440 · 390:
   ô hàng POS có dòng kích thước (không in) · tìm 6x30 / >=6x<40 / chữ + mẫu, gợi ý đọc mẫu theo khuôn · Hàng hoá: cột sửa tại chỗ (gõ 30*62*17 → chuẩn hoá khi lưu, gõ sai không lưu),
   sắp xếp (chưa có luôn cuối), Lọc kích thước (Alt+K) Số 1 ≥ …, chưa có · loại riêng (bảng ▸) → ô loại con ở POS · hồ sơ: xoá kích thước → tách từ Thông số (xem trước, giữ Thông số)
   · Nhóm hàng: đổi khuôn → cần xem lại · hộp thông tin có dòng Kích thước · in tạm không có kích thước. */
import { chromium } from 'playwright';
import { bang } from './bang.mjs';

const URL = process.env.POS_URL || 'http://localhost:4173/';
let fail = 0;
const br = bang(await chromium.launch());
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + W + ' ' + m); if (!c) fail++; };
  const pg = await br.newPage({ viewport: { width: W, height: H } }), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
  const w = (t = 250) => pg.waitForTimeout(t), kb = pg.keyboard, ev = (f, a) => pg.evaluate(f, a), txt = (s) => pg.locator(s).first().innerText();
  const toast = async () => (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' ');
  const tiles = () => ev(() => [...document.querySelectorAll('[data-testid=grid] > [data-pid], [data-testid=grid] [data-testid=kid]')].map((t) => t.dataset.pid + (t.dataset.vid ? '|' + t.dataset.vid : '')));
  const q = async (s) => { await pg.fill('#q', s); await w(400); return tiles(); };
  const hh = async () => { await ev(() => { location.hash = '#/hang-hoa'; }); await w(800); };
  const pos = async () => { await ev(() => { location.hash = '#/'; }); await w(800); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const save = async () => { await kb.press('Control+Enter'); await w(500); };
  const cell = (id, vid) => pg.locator(vid ? `#sp-t tr[data-id="${id}"][data-vid="${vid}"] input[data-f=sz]` : `#sp-t tr[data-id="${id}"]:not([data-vid]) input[data-f=sz]`);
  try {
    await pg.goto(URL); await ev(() => localStorage.clear()); await pg.goto(URL + '?fresh'); await pg.waitForSelector('[data-pid]');
    /* POS */
    await q('oc vit');
    ok(/6 × 30 mm/.test(await txt('[data-pid=oc] [data-sz]')) && !(await pg.locator('[data-pid=keo] [data-sz]').count()), 'ô Ốc vít M6 có dòng kích thước "6 × 30 mm", hàng chưa có thì không có dòng');
    ok(JSON.stringify(await q('6x30')) === '["oc"]', 'gõ 6x30 → chỉ Ốc vít M6');
    await q('>=6x<40');
    ok(/Kích thước: M ≥ 6, dài < 40/.test(await txt('[data-testid=sz-hint]')) && (await tiles()).includes('oc'), '>=6x<40: gợi ý đọc mẫu theo khuôn nhóm Inox (M, dài), ra Ốc vít');
    ok((await q('>=7x<40')).length === 0, '>=7x<40: không ra (M = 6)');
    ok(/hàng cùng tìm chưa có kích thước/.test(await txt('#q ~ * [data-testid=sz-no], [data-testid=sz-no]')), 'báo số hàng cùng tìm chưa có kích thước');
    ok((await q('keo')).includes('keo'), 'tìm chữ như cũ: hàng chưa có kích thước vẫn ra');
    /* TK-1: hàng chưa khai kích thước, chỉ có trong tên → đủ toán tử, * = x */
    await ev(() => { const P = window.__spos.products, b = P.find((p) => p.id === 'bang'); P.push({ ...structuredClone(b), id: 'phot', name: 'Phớt dầu TC 10x30x6', code: 'PH-TK1', sz: undefined, variants: undefined, alias: '', spec: '' }); });
    for (const s of ['phốt 10x30x*', 'phot 10x28-32x>5', 'phot 10*30*6']) ok((await q(s)).includes('phot'), `TK-1: "${s}" ra Phớt dầu TC 10x30x6 (kích thước trong tên)`);
    ok(!(await q('phot 10x30x7')).includes('phot'), 'TK-1: "phot 10x30x7" không ra');
    await ev(() => { const P = window.__spos.products; P.splice(P.findIndex((p) => p.id === 'phot'), 1); });
    await q('');
    /* Hàng hoá: cột Kích thước */
    await hh();
    if (W < 640) { /* điện thoại: bảng thành thẻ, ô vẫn sửa được */ }
    await cell('keo').fill('30*62*17'); await w(200);
    await pg.fill('#q', ''); await save();
    ok((await cell('keo').inputValue()) === '30 × 62 × 17' && /Đã lưu 1 thay đổi/.test(await toast()), 'Hàng hoá: gõ 30*62*17 → Ctrl+Enter lưu, hiện "30 × 62 × 17"');
    await cell('bang').fill('10xx5'); await w(200); await save();
    ok(/kích thước: Hai dấu x/.test(await toast()), 'gõ sai "10xx5" → không lưu, báo lỗi');
    await cell('bang').fill('9x20'); await w(200); await save();
    /* sắp xếp */
    const srt = async () => { if (W < 640) { if (!(await pg.locator('#szf-sort').count())) await (async () => { if (!(await pg.locator('#b-szf').isVisible())) await pg.getByTestId('b-filter').click(); await pg.click('#b-szf'); })(); await pg.click('#szf-sort'); } else await pg.click('#sort-sz'); await w(300); };
    await srt();
    const ord = await ev(() => [...document.querySelectorAll('#sp-t tr[data-id]:not([data-vid]) input[data-f=sz]')].map((x) => x.value));
    const nz = ord.filter(Boolean);
    ok(nz[0] === '6 × 30' && nz.includes('9 × 20') && nz.indexOf('9 × 20') < nz.indexOf('30 × 62 × 17') && ord.slice(ord.indexOf('')).every((x) => x === ''), 'sắp xếp ↑: 6 × 30 → 9 × 20 → 30 × 62 × 17, chưa có dồn cuối ' + nz.join(' | '));
    await srt();
    const o2 = await ev(() => [...document.querySelectorAll('#sp-t tr[data-id]:not([data-vid]) input[data-f=sz]')].map((x) => x.value));
    ok(o2[0] === '30 × 62 × 17' && o2[o2.length - 1] === '', 'sắp xếp ↓: lớn trước, chưa có vẫn cuối');
    /* Lọc kích thước */
    if (await pg.locator('#szf-sort').count()) { await (async () => { if (!(await pg.locator('#b-szf').isVisible())) await pg.getByTestId('b-filter').click(); await pg.click('#b-szf'); })(); await w(200); } /* điện thoại: đóng ô lọc đã mở để sắp xếp */
    await ev(() => document.activeElement?.blur()); await kb.press('Alt+k'); await w(300);
    ok(await pg.getByTestId('sz-f').isVisible() && /Chưa chọn nhóm/.test(await txt('[data-testid=sz-f]')), 'Alt+K mở Lọc kích thước (chưa chọn nhóm: Số 1, Số 2…)');
    await pg.selectOption('#szf-o0', '>='); await pg.fill('#szf-v0', '9'); await w(300);
    let ids = await ev(() => [...new Set([...document.querySelectorAll('#sp-t tr[data-id]')].map((r) => r.dataset.id))]);
    ok(ids.includes('keo') && ids.includes('bang') && !ids.includes('oc') && /chưa có kích thước \(không khớp lọc\)/.test(await txt('[data-testid=sz-count]')), 'Số 1 ≥ 9 → Keo (30…), Băng keo (9…), không Ốc (6); đếm hàng chưa có');
    await pg.fill('#szf-v1', '20'); await w(300);
    ok((await pg.inputValue('#szf-o1')) === '=' && JSON.stringify(await ev(() => [...new Set([...document.querySelectorAll('#sp-t tr[data-id]')].map((r) => r.dataset.id))])) === '["bang"]', 'gõ số ở Số 2 chưa chọn dấu → "=": 20 → chỉ Băng keo');
    await pg.getByTestId('sz-f').getByRole('button', { name: 'Xoá lọc' }).click(); await w(200);
    await pg.check('#szf-no'); await w(300);
    ids = await ev(() => [...new Set([...document.querySelectorAll('#sp-t tr[data-id]')].map((r) => r.dataset.id))]);
    ok(!ids.includes('keo') && !ids.includes('oc') && ids.length > 3, 'Chỉ hàng chưa có kích thước: không còn Keo, Ốc');
    await (async () => { if (!(await pg.locator('#b-szf').isVisible())) await pg.getByTestId('b-filter').click(); await pg.click('#b-szf'); })(); await w(300);
    /* loại riêng: bảng ▸ Bu lông, loại M8-20-IN */
    await pg.fill('#q', 'bu long luc giac'); await w(400);
    await pg.click('#xp_bl'); await w(300);
    const vk = await ev(() => document.querySelector('#sp-t tr[data-id=bl][data-vid]')?.dataset.vid);
    await cell('bl', vk).fill('8x20'); await w(200); await save();
    ok((await cell('bl', vk).inputValue()) === '8 × 20', `loại ${vk}: gõ kích thước riêng 8x20 → lưu`);
    await pg.fill('#q', ''); await w(200);
    /* hồ sơ: xoá kích thước Ốc → tách từ Thông số "M6 × 30 mm" */
    await pg.fill('#q', 'oc vit inox'); await w(300); await cell('oc').focus(); await kb.press('Alt+e'); await w(800);
    ok((await pg.inputValue('#e-sz')) === '6 × 30' && /M = 6/.test(await txt('[data-testid=e-sz-h]')), 'hồ sơ: ô Kích thước 6 × 30, nhãn khuôn M = 6, dài = 30');
    await pg.fill('#e-sz', '6xx'); await pg.locator('#e-sz').press('Enter'); await w(200);
    ok(/Không lưu: Hai dấu x/.test(await txt('[data-testid=e-sz-h]')), 'hồ sơ: gõ sai → "Không lưu: …"');
    await pg.fill('#e-sz', ''); await pg.locator('#e-sz').press('Enter'); await w(200);
    await save(); await w(600);
    if (await pg.locator('#e-sz').count()) { await kb.press('Escape'); await w(600); }
    await pg.click('#b-more'); await w(200); await pg.click('#b-tach'); await w(400);
    const tr = await ev(() => [...document.querySelectorAll('[data-testid=tach] tbody tr')].map((r) => r.innerText));
    ok(tr.some((r) => /Ốc vít inox M6/.test(r) && /Thông số/.test(r) && /6 × 30/.test(r)), 'Tách: Ốc vít lấy từ Thông số "M6 × 30 mm" → 6 × 30 ' + tr.length + ' dòng');
    ok(!(await pg.isChecked('#t-del')), 'mặc định giữ nguyên Thông số');
    await save();
    await pg.fill('#q', 'oc vit inox'); await w(300);
    ok((await cell('oc').inputValue()) === '6 × 30' && /Đã thêm kích thước/.test(await toast()), 'ghi: Ốc có lại 6 × 30, Thông số giữ');
    await pg.fill('#q', ''); await w(200);
    /* Nhóm hàng: khuôn */
    await ev(() => document.activeElement?.blur()); await kb.press('Alt+4'); await w(500); /* tab Nhóm hàng */
    const kt = pg.locator('tr[data-cat=oc-inox] [data-testid=c-kt]');
    ok(/M × dài · mm/.test(await kt.innerText()), 'Nhóm hàng › Inox: cột Kích thước "M × dài · mm"');
    await kt.click(); await w(300);
    await pg.fill('#kh-k', 'M, dài, x'); await pg.fill('#kh-n', '3'); await pg.click('#kh-ok'); await w(400);
    ok(/cần xem lại/.test(await toast()), 'đổi khuôn M, dài, x (3 số bắt buộc) → báo hàng cần xem lại, số giữ nguyên');
    await ev(() => document.activeElement?.blur()); await kb.press('Alt+1'); await w(500);
    await (async () => { if (!(await pg.locator('#b-szf').isVisible())) await pg.getByTestId('b-filter').click(); await pg.click('#b-szf'); })(); await w(200); await pg.check('#szf-rv'); await w(300);
    ids = await ev(() => [...new Set([...document.querySelectorAll('#sp-t tr[data-id]')].map((r) => r.dataset.id))]);
    ok(ids.includes('oc') && ids.includes('bl') && !ids.includes('keo'), 'Cần xem lại: Ốc (2 số), Bu lông (loại 8 × 20) · không Keo (nhóm khác) ' + ids.join(','));
    ok(/thiếu x/.test(await txt('#sp-t tr[data-id=oc] [data-testid=sz-flag]')), 'dòng Ốc: ⚠ thiếu x');
    await (async () => { if (!(await pg.locator('#b-szf').isVisible())) await pg.getByTestId('b-filter').click(); await pg.click('#b-szf'); })(); await w(200);
    /* POS: loại con, hộp thông tin, in tạm */
    await pos();
    ok((await q('8x20')).includes('bl|' + vk), 'POS gõ 8x20 → ô loại con Bu lông ' + vk);
    await q('oc vit');
    await pg.locator('[data-pid=oc]').first().click(); await w(300);
    await pg.fill('#q', ''); await w(200);
    await pg.locator('[data-pid=oc]').first().hover().catch(() => {});
    await pg.locator('[data-pid=oc] [aria-label="Ảnh / thông tin"]').first().click(); await w(500);
    ok(/6 × 30 mm \(M × dài × x\)/.test(await txt('[data-testid=if-sz]')), 'hộp thông tin: Kích thước 6 × 30 mm (M × dài × x) · không in');
    await kb.press('Escape'); await w(300);
    await q('keo dan ong'); await pg.locator('[data-pid=keo]').first().click(); await w(300); await pg.fill('#q', ''); await w(200);
    await pg.locator('#q').focus(); await kb.press('Alt+p'); await w(400);
    const slip = await txt('[data-testid=tmp-slip]');
    ok(/Keo dán ống PVC/.test(slip) && !/30 × 62|30x62/.test(slip), 'in tạm: có Keo dán (kích thước 30 × 62 × 17), không in kích thước');
    await kb.press('Escape'); await w(200);
  } catch (e) { ok(false, 'lỗi: ' + e.message.split('\n').slice(0, 3).join(' ')); await pg.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + `/kt-${W}.png` }).catch(() => {}); }
  ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
  ok(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), 'không tràn ngang');
  await pg.close();
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
