/* DV-6 trên MÁY CHỦ THẬT ("đồng ý DV-6C1…C4", wireframe dich-vu-6.html): ảnh 6 + 6, một hàng không tràn, phóng to ·
   trả từng phần theo món đã quét, nhiều lần, giấy xác nhận từng lần, in Còn lại tại tiệm · khách lấy về · In khi lưu ở hộp Gửi đi, máy nhớ · 1440 + 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call, rq, tok } = await asUser('Chủ');
const T = Date.now() % 100000, hen = new Date(Date.now() + 3 * 864e5).toLocaleDateString('sv');
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const PH = '0917 ' + String(T).padStart(5, '0').slice(-3) + ' ' + String(W).slice(-3), NM = `Chị Sáu ${W} ${T}`;
  const mkc = (names) => call('POST', 'svc/sc', { name: NM, phone: PH, hen, items: names.map((n) => ({ name: n, kind: 'sc', tt: 'Cũ' })) });
  const jobs = [], ctx = await br.newContext({ viewport: { width: W, height: H } }), pg = await ctx.newPage(), kb = pg.keyboard, w = (t = 400) => pg.waitForTimeout(t);
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('request', (r) => { if (r.method() === 'POST' && /print\/jobs$/.test(r.url())) jobs.push(JSON.parse(r.postData())); });
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = (root) => pg.evaluate((root) => [...document.querySelectorAll(root + ' *')].filter((e) => e.offsetParent && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName) && !e.closest('.overflow-x-auto,.ttw,[role=tablist]'))
    .filter((e) => !(e.scrollWidth <= e.clientWidth + 2 || getComputedStyle(e).overflowX !== 'visible')).map((e) => e.tagName + '.' + e.className.toString().slice(0, 60) + ':' + (e.innerText || '').slice(0, 40))
    .concat(document.documentElement.scrollWidth <= innerWidth + 1 ? [] : ['PAGE']), root).then((a) => { if (a.length) console.log('  tràn:', JSON.stringify(a.slice(0, 4))); return !a.length; });
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dv6-${W}-${n}.png`, fullPage: true }) : null);
  const txt = (sel) => pg.locator(sel).first().innerText().catch(() => '');
  const open = async (no) => {
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, no); await w(400); await pg.reload(); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${no}"]`); await w(); }
  };
  const get = async (no) => (await call('GET', 'svc/sc?q=' + no))[0];
  const scan = async (c) => { await pg.fill('#tr-q', c); await kb.press('Enter'); await w(300); };
  const it = (c, sel) => pg.locator(`[data-it="${c}"] ${sel}`);
  const jpg = async (n) => { const b = await pg.screenshot({ type: 'jpeg', quality: 30 }); return Array.from({ length: n }, (_, i) => ({ name: `a${i}.jpg`, mimeType: 'image/jpeg', buffer: b })); };
  try {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
    /* C1 ảnh */
    const a = await mkc(['Máy khoan DV6', 'Quạt DV6', 'Bơm DV6']), no = a.no, C = (i) => `${no}-${i + 1}`;
    await open(no);
    await pg.setInputFiles('[data-testid=it-ph-0-file]', await jpg(6)); await w(3000);
    ok(await pg.locator('[data-testid=it-ph-0] [data-ph]').count() === 6 && !(await pg.getByTestId('it-ph-0-add').count()), `${W}: đủ 6 ảnh lúc nhận: hết nút chụp ở dòng này`);
    ok(await noX('[data-testid=sc-det]'), `${W}: 6 ảnh một hàng không tràn trang`);
    await call('POST', `svc/sc/${no}/step`, { i: 0, a: 'kiem' });
    await open(no);
    ok(await pg.getByTestId('it-ph-0-nhan').isVisible() && await pg.getByTestId('it-ph-0-add').isVisible(), `${W}: sau tiếp nhận: dòng Lúc nhận + dòng Lúc sửa / trả chụp được thêm`);
    await pg.setInputFiles('[data-testid=it-ph-0-file]', await jpg(2)); await w(1800);
    ok((await get(no)).photos.filter((p) => p.st !== 'nhan').length === 2 && await pg.locator('[data-testid=it-ph-0] [data-ph]').count() === 2, `${W}: 2 ảnh vào dòng Lúc sửa / trả`);
    await shot('anh');
    await pg.locator('[data-testid=it-ph-0-nhan] [data-ph] button').first().click(); await w(700);
    ok(/Lúc nhận · ảnh 1 \/ 6/.test(await txt('[data-modal]')), `${W}: xem lớn: tiêu đề theo dòng`);
    await pg.click('[data-testid=ph-in]'); await w(100); await kb.press('+'); await w(150);
    ok(await txt('[data-testid=ph-zoom]') === '200%', `${W}: phóng to bằng nút + phím`);
    const bx = await pg.getByTestId('ph-stage').boundingBox();
    await pg.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await pg.mouse.down(); await pg.mouse.move(bx.x + bx.width / 2 + 40, bx.y + bx.height / 2 + 10); await pg.mouse.up(); await w(100);
    ok(/translate\(40px, 10px\)/.test(await pg.evaluate(() => document.querySelector('[data-testid=ph-stage] > div').style.transform)), `${W}: kéo xem chỗ khác khi đang phóng`);
    await kb.press('ArrowRight'); await w(300);
    ok(await txt('[data-testid=ph-zoom]') === '100%' && /ảnh 2 \/ 6/.test(await txt('[data-modal]')), `${W}: sang ảnh khác: về 100%`);
    await pg.getByTestId('ph-stage').dblclick(); await w(150);
    ok(await txt('[data-testid=ph-zoom]') === '250%', `${W}: bấm đúp phóng to`);
    ok(await noX('[data-modal]'), `${W}: khung xem lớn không tràn`);
    await shot('zoom');
    await kb.press('Escape'); await w(300);
    /* C3 khách lấy về + C2 trả từng phần */
    await open(no);
    await it(C(1), '[data-go=lv]').click(); await w(400);
    ok(await pg.getByTestId('lv-ask').isVisible(), `${W}: Khách lấy về hỏi xác nhận`);
    await pg.click('#lv-ok'); await w(1000);
    ok((await get(no)).items[1].st === 'lv' && /Khách lấy về, chưa sửa/.test(await txt(`[data-it="${C(1)}"]`)), `${W}: món chuyển Khách lấy về, chưa sửa`);
    await call('POST', `svc/sc/${no}/step`, { i: 2, a: 'kiem' }); await call('POST', `svc/sc/${no}/step`, { i: 2, a: 'kh' });
    await call('POST', `svc/sc/${no}/step`, { i: 0, a: 'kh' });
    await open(no);
    await pg.getByTestId('sc-tra').click(); await w(500);
    ok(await pg.locator(`[data-testid=tr-ph-0] [data-ph]`).count() === 6, `${W}: hộp Trả khách: ảnh lúc nhận để đối chiếu`);
    await pg.locator('[data-testid=tr-ph-0] [data-ph] button').first().click(); await w(500); await kb.press('Escape'); await w(400);
    ok(await pg.evaluate(() => document.activeElement?.id === 'tr-q'), `${W}: đóng ảnh: con trỏ về ô quét`);
    ok(/chưa quét món nào/.test(await txt('#tr-ok')), `${W}: chưa quét: nút báo chưa quét`);
    await pg.fill('#tr-sc', no); await pg.click('#tr-ok'); await w(300);
    ok(/Quét ít nhất 1 món/.test(await txt('[data-testid=tr-msg]')), `${W}: chưa quét → chặn`);
    await scan(C(1)); await scan(C(1));
    ok(/đã quét trong lần này/.test(await txt('[data-testid=tr-msg]')), `${W}: quét trùng → báo`);
    ok(/TRẢ 1 MÓN/.test(await txt('#tr-ok')) && /chưa trả/.test(await txt(`[data-tr="${C(0)}"]`)), `${W}: quét món nào trả món đó, món khác ghi chưa trả`);
    ok(await noX('[data-modal]'), `${W}: hộp Trả khách có ảnh không tràn`);
    await shot('tra');
    jobs.length = 0; await pg.click('#tr-ok'); await w(1800);
    let s = await get(no);
    const pt = jobs.find((j) => /phiếu trả/.test(j.title))?.html ?? '';
    ok(s.items.map((x) => x.st).join() === 'kh,tra,kh' && s.items[1].lot === 1, `${W}: lần 1 chỉ trả món đã quét`);
    ok(pt.includes('Còn lại tại tiệm: 2 món') && pt.includes(C(0)) && pt.includes('Giữ phiếu tiếp nhận'), `${W}: phiếu trả: Còn lại tại tiệm + nhắc giữ phiếu`);
    await open(no);
    ok(/Đã trả 1 \/ 3/.test(await pg.evaluate(() => document.body.innerText)) || W < 1024, `${W}: danh sách: nhãn Đã trả 1 / 3`);
    ok(/lần 1/.test(await txt(`[data-it="${C(1)}"] [data-testid=it-tra]`)), `${W}: thẻ món: đã trả, người nhận`);
    /* lần 2: không mang phiếu, quét thêm sau khi in → in lại */
    await pg.getByTestId('sc-tra').click(); await w(500);
    await pg.click('[data-rk=khong]'); await w(200);
    await scan(C(1));
    ok(/đã trả rồi/.test(await txt('[data-testid=tr-msg]')), `${W}: quét món đã trả → báo`);
    await pg.fill('#tr-rp', PH); await pg.fill('#tr-rn', 'Anh Hùng ' + T); await scan(C(0));
    jobs.length = 0; await pg.click('#tr-xn'); await w(1000);
    const x1 = jobs.find((j) => /giấy xác nhận/.test(j.title))?.html ?? '';
    ok(x1.includes(C(0)) && !x1.includes(C(2)), `${W}: giấy xác nhận chỉ ghi món đã quét`);
    await pg.setInputFiles('[data-testid=tr-nn-file]', await jpg(1)); await w(1600);
    await scan(C(2));
    ok(/in và chụp lại/.test(await txt('[data-testid=tr-msg]')) && await pg.locator('[data-testid=tr-nn] [data-ph]').count() === 0, `${W}: quét thêm sau khi chụp → bắt in + chụp lại`);
    await pg.click('#tr-xn'); await w(800);
    await pg.setInputFiles('[data-testid=tr-nn-file]', await jpg(1)); await w(1600);
    await pg.click('#tr-ok'); await w(2200);
    s = await get(no);
    ok(s.items.every((x) => x.st === 'tra') && s.items[0].lot === 2 && s.photos.filter((p) => p.kind === 'xn' && p.lot === 2).length === 1, `${W}: lần 2 trả nốt, 1 giấy gắn lần 2, ảnh chụp cũ không tính`);
    /* C4 In khi lưu */
    const g = await mkc(['Máy mài DV6']), gc = `${g.no}-1`;
    for (const [a, b] of [['kiem'], ['bg', { cong: 1000, lk: [] }], ['dong', { who: '' }]]) await call('POST', `svc/sc/${g.no}/step`, { i: 0, a, ...(b ?? {}) });
    await open(g.no);
    await it(gc, '[data-go=gui]').click(); await w(400);
    await pg.selectOption('#g-to', 'new'); await pg.fill('#g-new', 'Hãng DV6'); await pg.click('[data-c6=cg]'); /* SN-1: mặc định Gửi ngay → chọn Để sau */
    await pg.locator('[data-gt=k80]').click(); await pg.locator('[data-gp=a4]').click(); await w(100);
    ok(await noX('[data-testid=sc-det]'), `${W}: hộp Gửi đi có In khi lưu không tràn`);
    await shot('gui');
    jobs.length = 0; await pg.focus('#g-new'); await kb.press('Control+Enter'); await w(1800);
    const jt = jobs.find((j) => /^tem gửi ngoài/.test(j.title)), jp = jobs.find((j) => /phiếu gửi sửa/.test(j.title));
    ok(jt?.dev === 'k80' && jp?.dev === 'a4', `${W}: in đúng máy đã chọn: tem K80, phiếu gửi A4`);
    jobs.length = 0; await it(gc, '[data-testid^=it-more-]').click(); await w(200); await pg.locator('[role=menu] [data-go=pg]').click(); await w(1000); /* DV-16 D2: In lại phiếu gửi trong ⋯ */
    ok(jobs[0]?.dev === 'a4', `${W}: In lại phiếu gửi theo lựa chọn đã nhớ`);
    const g2 = await mkc(['Máy mài 2 DV6']), gc2 = `${g2.no}-1`;
    for (const [a, b] of [['kiem'], ['bg', { cong: 1000, lk: [] }], ['dong', { who: '' }]]) await call('POST', `svc/sc/${g2.no}/step`, { i: 0, a, ...(b ?? {}) });
    await open(g2.no);
    await it(gc2, '[data-go=gui]').click(); await w(400);
    ok(await pg.locator('[data-gt=k80][aria-checked=true]').count() === 1 && await pg.locator('[data-gp=a4][aria-checked=true]').count() === 1, `${W}: mở lại: máy nhớ lựa chọn`);
    await pg.locator('[data-gt="0"]').click(); await pg.locator('[data-gp="0"]').click(); await w(100);
    await pg.selectOption('#g-to', 'new'); await pg.fill('#g-new', 'Hãng DV6'); await pg.click('[data-c6=cg]');
    jobs.length = 0; await pg.click('#g-ok'); await w(1500);
    ok(!jobs.length && !(await it(gc2, '[data-testid^=it-more-]').count()), `${W}: chọn không in: không gửi lệnh in, tắt In lại`);
    await pg.evaluate(() => { for (const k of ['spos.sc.may', 'spos.sc.pg']) localStorage.removeItem(k); });
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n').slice(0, 6).join(' | ')}`); await shot('err'); }
  await ctx.close();
}
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close(); await rq.dispose(); void tok;
console.log(fail ? `dv6-real: ${fail} FAIL` : 'dv6-real: ALL PASS');
process.exit(fail ? 1 : 0);
