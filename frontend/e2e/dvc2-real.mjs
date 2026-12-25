/* DV-C2 trên MÁY CHỦ THẬT ("đồng ý DV-C2C1…C6", wireframe sua-chua-c2.html): Mẫu in › Dịch vụ quy định giữ hàng + hỏi hãng (Ctrl+S) ·
   gửi thợ ngoài (in tem + phiếu gửi sửa, quá số ngày → "Hỏi hãng") → nhận về quét tem, tiền thợ vào sổ công · đổi mới (nhân viên PIN, phiếu xuất Đổi bảo hành) ·
   nhật ký liên hệ + chép tin Zalo · khách bỏ (PIN Chủ) → nhập kho thu hồi · kiểm kệ · nhắc SĐT khách lẻ khi thanh toán · chống tràn 1440 + 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000, iso = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv');
const SP0 = (await call('GET', 'catalog')).svcPrint;
const keo = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
await call('PUT', 'catalog/products/keo', { ...keo, warranty: '6 tháng', warrantyOwn: true });
const tho = 'Thợ Tư C2 ' + T, xid = (await call('POST', 'sales/partners', { name: tho, phone: '0909 000 ' + String(T).slice(-3) })).id;
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const PH = `0916 ${String(T).padStart(5, '0').slice(0, 3)} ${String(W).slice(-3)}`, NM = `Anh C2 ${W} ${T}`;
  const hd = (await call('POST', 'sales/invoices', { uid: `c2-${W}-${T}`, cid: 'walk', walk: { name: NM, phone: PH }, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }],
    need: 24000, pay: { cash: 24000 }, discount: { type: 'vnd', val: 0 } })).no;
  const s = await call('POST', 'svc/sc', { name: NM, phone: PH, hen: iso(3), items: [{ hd, hdi: 0, kind: 'bh', loi: 'Không quay', tt: 'Trầy', ke: 'K1' }, { hd, hdi: 0, kind: 'bh', loi: 'Rò', tt: 'Móp', ke: 'K2' },
    { name: 'Quạt bỏ C2 ' + T, kind: 'sc', tt: 'Cũ', ke: 'K3' }] });
  const no = s.no, C = (i) => `${no}-${i + 1}`;
  for (const a of ['kiem', 'kh']) await call('POST', `svc/sc/${no}/step`, { i: 2, a });
  const mk = async () => { const c = await br.newContext({ viewport: { width: W, height: H }, permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage();
    p.on('pageerror', (e) => errs.push(e.message)); p.on('request', (r) => { if (r.method() === 'POST' && /print\/jobs$/.test(r.url())) jobs.push(JSON.parse(r.postData())); }); return [c, p, p.keyboard]; };
  const jobs = [];
  let [ctx, pg, kb] = await mk();
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = (root) => pg.evaluate((root) => [...document.querySelectorAll(root + ' *')].filter((e) => e.offsetParent && e.tagName !== 'INPUT' && e.tagName !== 'TEXTAREA' && e.tagName !== 'SELECT' && !e.closest('.overflow-x-auto,.ttw,[role=tablist]'))
    .filter((e) => !(e.scrollWidth <= e.clientWidth + 2 || getComputedStyle(e).overflowX !== 'visible')).map((e) => e.tagName + '.' + e.className.toString().slice(0, 60) + ':' + (e.innerText || '').slice(0, 40))
    .concat(document.documentElement.scrollWidth <= innerWidth + 1 ? [] : ['PAGE']), root).then((a) => { if (a.length) console.log('  tràn:', JSON.stringify(a.slice(0, 4))); return !a.length; });
  const oneLine = (sel) => pg.evaluate((sel) => [...document.querySelectorAll(sel)].filter((x) => x.offsetParent).every((x) => new Set([...x.getClientRects()].map((r) => Math.round(r.top))).size <= 1), sel);
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dvc2-${W}-${n}.png`, fullPage: true }) : null);
  const txt = (sel) => pg.locator(sel).first().innerText().catch(() => '');
  const item = async (i) => (await call('GET', 'svc/sc?q=' + no))[0].items[i];
  const it = (i, sel) => pg.locator(`[data-it="${C(i)}"] ${sel}`);
  const pin = async () => { await pg.waitForSelector('#pin-in'); await pg.getByRole('radio', { name: 'Chủ' }).click().catch(() => {}); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(1200); };
  const login = async (who) => {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
  };
  const open = async () => {
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, no); await w(400); await pg.reload(); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${no}"]`); await w(); }
  };
  try {
    await login('Chủ');
    /* C5 · Mẫu in › Dịch vụ: quy định giữ hàng + hỏi hãng */
    await pg.evaluate(() => { location.hash = '#/mau-in'; }); await w(1000);
    await pg.evaluate(() => { location.hash = '#/cai-dat?m=hold'; }); await w(1000); /* HT-2: điện thoại không có menu trên trang con → mở thẳng */
    for (const [id, v] of [['#sp-r0', '20'], ['#sp-r1', '60'], ['#sp-r2', '10'], ['#sp-ask', '5']]) { await pg.fill(id, v); await kb.press('Tab'); }
    ok(/Quá 20 ngày.*Quá 60 ngày.*10 ngày/.test(await txt('[data-testid=sp-rule-prev]')), `${W}: xem trước câu quy định giữ hàng theo số mới`);
    await kb.press('Control+s'); await w(900);
    const sp = (await call('GET', 'catalog')).svcPrint;
    ok(sp.rule.join() === '20,60,10' && sp.ask === 5, `${W}: Ctrl+S lưu quy định giữ hàng + hỏi hãng → máy chủ`);
    ok(await noX('[data-testid=sp-edit]'), `${W}: tab Dịch vụ (thêm Quy định giữ hàng) không tràn`);
    await shot('mau');
    const s2 = await call('POST', 'svc/sc', { name: NM, phone: PH, hen: iso(3), items: [{ name: 'Máy thử quy định', kind: 'sc', tt: 'Cũ' }] });
    ok(s2.rule.join() === '20,60,10' && (W !== 1440 || s.rule.join() !== '20,60,10'), `${W}: phiếu mới lấy số mới, phiếu cũ giữ số khách đã ký`);
    for (const a of ['kiem', 'kh']) await call('POST', `svc/sc/${s2.no}/step`, { i: 0, a });
    await call('POST', `svc/sc/${s2.no}/tra`, { items: [0], scans: { 0: 'q' }, recv: { k: 'co', scan: s2.no } });

    /* C1 · gửi thợ ngoài (ngày gửi lùi 8 ngày → quá 5 ngày: Hỏi hãng) → nhận về */
    await open();
    await it(0, '[data-go=kiem]').click(); await w(800);
    await pg.setInputFiles(`[data-it="${C(0)}"] [data-testid=it-ph-0-file]`, [{ name: 'a.png', mimeType: 'image/png', buffer: PNG }]).catch(() => {}); await w(1500); /* SN-1: gửi ngay cần ảnh */
    await it(0, '[data-go=gui]').click(); await w(500);
    await pg.click('[data-gk=tho]'); await pg.selectOption('#g-to', xid); await pg.fill('#g-d', iso(-8)); /* SN-1: Gửi ngay mặc định, kèm phần gửi đi */
    await pg.fill('#c6-nx', 'Xe Phương Trang'); await pg.fill('#c6-nxp', '0909 123 456'); await pg.fill('#g-note', 'gấp');
    ok(await noX('[data-testid=sc-det]') && await oneLine('[data-testid=g-form] [role=radio], #g-ok'), `${W}: hộp Gửi đi không tràn, nút / cách gửi không ngắt dòng`);
    await shot('gui');
    jobs.length = 0; await pg.focus('#g-note'); await kb.press('Control+Enter'); await w(2200);
    let x = await item(0);
    ok(x.st === 'hang' && x.ext.to === tho && x.ext.how === 'xe' && x.ext.d === iso(-8), `${W}: gửi: Đang ở hãng / thợ ngoài · ${x.ext.to} · nhà xe · ngày gửi`);
    const tm = jobs.find((j) => /^tem gửi ngoài/.test(j.title)), pgs = jobs.find((j) => /phiếu gửi sửa/.test(j.title));
    ok(tm && pgs?.dev === 'k80' && pgs.html.includes('PHIẾU GỬI SỬA') && pgs.html.includes(tho) && !pgs.html.includes(PH) && !tm.html.includes(NM), `${W}: in tem gửi ngoài (ẩn khách) + phiếu gửi sửa K80 không SĐT khách`);
    ok(/Quá 5 ngày: hỏi hãng/.test(await txt(`[data-it="${C(0)}"] [data-testid=it-ext]`)), `${W}: gửi 8 ngày > 5 → thẻ món "hỏi hãng"`);
    await it(0, '[data-go=ve]').click(); await w(400);
    await pg.fill('#v-q', 'SC999999-1'); await kb.press('Enter'); await w(200);
    ok(/Không phải món/.test(await txt('[data-testid=v-msg]')), `${W}: nhận về: quét nhầm tem → báo`);
    await pg.fill('#v-q', C(0)); await kb.press('Enter'); await w(200);
    await pg.locator('[data-kq=sua][aria-checked=true]').focus(); await kb.press('ArrowRight'); await w(150);
    await pg.click('[data-ck=co]'); await w(150); /* SN-1: chọn Có tính tiền */
    await pg.fill('#v-cost', '150000'); await kb.press('Tab'); await shot('ve');
    await pg.focus('#v-cost'); await kb.press('Control+Enter'); await w(1800);
    x = await item(0);
    const wk = (await call('GET', 'sales/work')).rows.find((r) => r.no === C(0));
    ok(x.st === 'xong' && x.ext.kq === 'doi' && x.ext.cost === 150000 && wk?.pay === 150000 && wk.src === 'bh', `${W}: nhận về: hãng đổi mới · tiền thợ 150.000 vào sổ công (${JSON.stringify(wk)})`);

    /* C3 · nhật ký liên hệ + chép tin Zalo → khách bỏ (PIN Chủ) → nhập kho thu hồi */
    await pg.click('#lh-zalo'); await w(400);
    const clip = await pg.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    ok(clip.includes(no) && clip.includes('Quạt bỏ C2'), `${W}: chép tin Zalo nhắc lấy (có số phiếu + món đã xong)`);
    await pg.click('#lh-add'); await w(300);
    await pg.locator('[data-lr=kbm][aria-checked=true]').focus(); await kb.press('ArrowRight'); await kb.press('ArrowRight'); await w(150);
    await pg.fill('#l-n', 'không lấy nữa'); await kb.press('Control+Enter'); await w(1200);
    ok(/Khách xác nhận bỏ.*không lấy nữa/.test(await txt('[data-testid=lh] [data-log]')), `${W}: ghi liên hệ "Khách xác nhận bỏ" (chỉ ghi thêm)`);
    ok(await noX('[data-testid=sc-det]'), `${W}: thẻ phiếu + nhật ký liên hệ không tràn`);
    await it(2, '[data-go=bo]').click(); await pin();
    x = await item(2);
    ok(x.st === 'bo' && /Khách xác nhận bỏ/.test(x.bo.why), `${W}: khách bỏ: căn cứ liên hệ + PIN Chủ → chờ xử lý`);
    await pg.waitForSelector('[data-testid=x-form]');
    await pg.fill('#x-n', 'Motor quạt thu hồi ' + W + ' ' + T);
    await pg.selectOption('#x-c', { index: 1 }); await pg.fill('#x-p', '50000'); await kb.press('Tab');
    ok(await noX('[data-testid=sc-det]') && await oneLine('[data-testid=x-form] [role=radio], #x-ok'), `${W}: hộp Xử lý khách bỏ không tràn`);
    await shot('xl');
    await pg.focus('#x-n'); await kb.press('Control+Enter'); await w(1800);
    x = await item(2);
    const np = (await call('GET', 'catalog')).products.find((p) => p.id === x.bo.pid);
    ok(x.st === 'kho' && np?.base === 50000 && np.stock === 1 && np.costFix === 0, `${W}: nhập kho: mã ${x.bo.code} giá 50.000, tồn 1, vốn 0 · phiếu ${x.bo.doc}`);
    const cd = await call('GET', `stock/card?pid=${x.bo.pid}`);
    ok(cd.rows.some((r) => r.k === 'Thu hồi hàng khách bỏ' && r.q === 1), `${W}: thẻ kho: phiếu "Thu hồi hàng khách bỏ"`);

    /* C4 · kiểm kệ: quét món 1, món 2 không quét → thiếu */
    await pg.click('#sc-kiem'); await pg.waitForSelector('[data-testid=k-list]'); await w(600);
    await pg.fill('#k-q', C(0)); await kb.press('Enter'); await w(200);
    ok(/✓/.test(await txt(`[data-k="${C(0)}"]`)) && await noX('[data-modal]'), `${W}: kiểm kệ: quét tem → ✓, hộp không tràn`);
    await shot('kiem');
    await kb.press('Control+Enter'); await w(1500);
    const kk = (await call('GET', 'svc/kiem')).last;
    ok(!kk.miss.some((m) => m.c === C(0)) && kk.miss.some((m) => m.c === C(1)) && /Không thấy/.test(await txt('[data-testid=k-res]')), `${W}: kiểm kệ XONG: món không quét vào danh sách thiếu`);
    await esc();
    if (W === 1440) {
      await pg.evaluate(() => { location.hash = '#/'; }); await pg.reload(); await w(1500); await esc();
      await kb.press('Alt+J'); await w(1200); await shot('rem');
      ok(/Không thấy khi kiểm kệ/.test(await pg.locator(`[data-rid="kk${C(1)}"]`).innerText().catch(() => '')), `${W}: Việc cần làm của Chủ: món không thấy khi kiểm kệ`);
      await esc();
    }
    await ctx.close(); [ctx, pg, kb] = await mk();

    /* C2 · đổi mới: nhân viên cần PIN · phiếu xuất Đổi bảo hành */
    await login('Lan'); await open();
    const st0 = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').stock;
    await it(1, '[data-go=kiem]').click(); await w(800);
    await it(1, '[data-go=doi]').click(); await w(500);
    ok(/Keo dán ống/.test(await txt('[data-testid=d-sel]')) && !(await pg.locator('[data-testid=d-cost]').count()), `${W}: đổi mới: mặc định đúng hàng theo HĐ · nhân viên không thấy chi phí BH`);
    ok(await noX('[data-testid=sc-det]') && await oneLine('[data-testid=d-form] [role=radio], #d-ok'), `${W}: hộp Đổi mới không tràn`);
    await shot('doi');
    await pg.focus('#d-q'); await kb.press('Control+Enter'); await pin();
    x = await item(1);
    const st1 = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo').stock;
    ok(x.st === 'xong' && x.doi.doc && x.doi.end && st1 === st0 - 1, `${W}: nhân viên + PIN → xuất kho ${x.doi.doc}, tồn ${st0} → ${st1}, BH tính tiếp đến ${x.doi.end}`);
    ok(/BH tính tiếp đến/.test(await txt(`[data-it="${C(1)}"] [data-testid=it-doi]`)) && !/chi phí BH/.test(await txt(`[data-it="${C(1)}"] [data-testid=it-doi]`)), `${W}: thẻ món: đổi mới + hạn BH, nhân viên không thấy chi phí`);
    const card = await call('GET', 'stock/card?pid=keo');
    ok(card.rows.some((r) => r.k === 'Đổi bảo hành' && r.no === x.doi.doc), `${W}: thẻ kho: phiếu Đổi bảo hành`);

    /* C6 · nhắc SĐT khách lẻ khi giỏ có hàng BH (không bắt buộc, Enter vẫn hoàn tất) */
    await pg.evaluate(() => { location.hash = '#/'; }); await w(1200); await esc();
    await pg.fill('#q', 'KEO-100'); await kb.press('Enter'); await w(500);
    await kb.press('F9'); await pg.waitForSelector('#py-ok'); await w(500);
    ok(await pg.getByTestId('py-ph').isVisible() && await noX('[data-modal]'), `${W}: thanh toán khách mua nhanh có hàng BH: nhắc ghi SĐT, không tràn`);
    await shot('pay');
    const ph2 = `0917 ${String(T).padStart(5, '0').slice(0, 3)} ${String(W).slice(-3)}`;
    await pg.fill('#py-wph', ph2); await kb.press('Enter'); await pg.waitForSelector('[data-testid=rcp-saved]'); await w(1200);
    const lk = await call('GET', 'svc/look?q=' + encodeURIComponent(ph2));
    ok(lk.length === 1 && lk[0].wty === '6 tháng', `${W}: Enter hoàn tất, HĐ lưu SĐT → tra bảo hành theo SĐT ra ngay`);
    await esc();
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n').slice(0, 6).join(' | ')}`); await shot('err'); }
  await ctx.close();
}
await call('PUT', 'catalog/settings/svcPrint', SP0);
await call('PUT', 'catalog/products/keo', { ...keo });
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `dvc2-real: ${fail} FAIL` : 'dvc2-real: ALL PASS');
process.exit(fail ? 1 : 0);
