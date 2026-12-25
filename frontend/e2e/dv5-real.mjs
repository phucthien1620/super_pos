/* DV-5 trên MÁY CHỦ THẬT ("đồng ý DV-5C1…C5", wireframe dich-vu-5.html): tiếp nhận nhiều khách (hỏi tách / cùng người mang, Esc huỷ, Lưu ra 2 phiếu, in từng phiếu) ·
   HĐ không SĐT · tra BH số lần, đang ở tiệm · đủ số lượng nhân viên cần PIN · BH nhiều lần · giấy xác nhận (in, bắt chụp, Zalo, PIN) · bổ sung tiền hãng · chống tràn 1440 + 390. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), lanApi = (await asUser('Lan')).call;
const T = Date.now() % 100000, hen = new Date(Date.now() + 3 * 864e5).toLocaleDateString('sv');
const keo = (await call('GET', 'catalog')).products.find((p) => p.id === 'keo');
await call('PUT', 'catalog/products/keo', { ...keo, warranty: '6 tháng', warrantyOwn: true });
const xid = (await call('POST', 'sales/partners', { name: 'Thợ DV5 ' + T, phone: '0909 111 ' + String(T).slice(-3) })).id;
const br = await chromium.launch(), errs = [];
for (const [W, H] of [[1440, 900], [390, 844]]) {
  const tail = String(T).padStart(5, '0').slice(-3) + ' ' + String(W).slice(-3), PA = '0916 ' + tail, PB = '0918 ' + tail, NA = `Chị Năm ${W} ${T}`, NB = `Anh Sáu ${W} ${T}`;
  const inv = async (u, walk) => (await call('POST', 'sales/invoices', { uid: `dv5-${u}-${W}-${T}`, cid: 'walk', walk, group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }],
    need: 24000, pay: { cash: 24000 }, discount: { type: 'vnd', val: 0 } })).no;
  const ha = await inv('a', { name: NA, phone: PA }), hb = await inv('b', { name: NB, phone: PB }), hw = await inv('w', {});
  const old = await call('POST', 'svc/sc', { name: NA, phone: PA, hen, items: [{ hd: ha, hdi: 0, kind: 'bh', tt: 'Cũ' }] });
  const mk = async () => { const c = await br.newContext({ viewport: { width: W, height: H }, permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage();
    await c.route(/zalo\.me/, (r) => { zalo.push(r.request().url()); return r.fulfill({ status: 200, body: 'zalo' }); }); /* không gọi ra Internet */
    p.on('pageerror', (e) => errs.push(e.message)); p.on('request', (r) => { if (r.method() === 'POST' && /print\/jobs$/.test(r.url())) jobs.push(JSON.parse(r.postData())); }); return [c, p, p.keyboard]; };
  const jobs = [], zalo = [];
  let [ctx, pg, kb] = await mk();
  const w = (t = 400) => pg.waitForTimeout(t);
  const esc = async () => { while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(200); } };
  const noX = (root) => pg.evaluate((root) => [...document.querySelectorAll(root + ' *')].filter((e) => e.offsetParent && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName) && !e.closest('.overflow-x-auto,.ttw,[role=tablist]'))
    .filter((e) => !(e.scrollWidth <= e.clientWidth + 2 || getComputedStyle(e).overflowX !== 'visible')).map((e) => e.tagName + '.' + e.className.toString().slice(0, 60) + ':' + (e.innerText || '').slice(0, 40))
    .concat(document.documentElement.scrollWidth <= innerWidth + 1 ? [] : ['PAGE']), root).then((a) => { if (a.length) console.log('  tràn:', JSON.stringify(a.slice(0, 4))); return !a.length; });
  const shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/dv5-${W}-${n}.png`, fullPage: true }) : null);
  const txt = (sel) => pg.locator(sel).first().innerText().catch(() => '');
  const pin = async () => { await pg.waitForSelector('#pin-in'); await pg.getByRole('radio', { name: 'Chủ' }).click().catch(() => {}); await pg.fill('#pin-in', '204816'); await kb.press('Enter'); await w(1500); };
  const login = async (who) => {
    await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await w(400);
    await pg.locator('[role=option]', { hasText: who }).click(); await kb.type('204816', { delay: 20 });
    await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await w(1500); await esc();
  };
  const open = async (no) => {
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, no); await w(400); await pg.reload(); await w(1800); await esc();
    if (W < 1024 && !(await pg.getByTestId('sc-det').isVisible())) { await pg.click(`[data-sc="${no}"]`); await w(); }
  };
  const look = async (q) => { await pg.fill('#sn-q', q); await w(800); };
  const jpg = async () => [{ name: 'giay.jpg', mimeType: 'image/jpeg', buffer: await pg.screenshot({ type: 'jpeg', quality: 40 }) }];
  try {
    /* C2 + C3: nhân viên tiếp nhận nhiều khách */
    await login('Lan');
    await kb.press('Alt+z'); await w(800); await kb.press('Alt+z'); await w(800); /* DV-7B */
    await look(ha);
    ok(/Đã BH 1 lần/.test(await txt('[data-testid=sn-hist]')) && /Đang ở tiệm/.test(await txt('[data-testid=sn-hist]')) && (await txt('[data-testid=sn-hist]')).includes(old.no), `${W}: tra BH: đã BH 1 lần, đang ở tiệm ${old.no}`);
    await pg.click(`[data-add="${ha}-0"]`); await w();
    ok(await pg.inputValue('#sn-ph') === PA, `${W}: món đầu: lấy tên + SĐT theo HĐ`);
    await look(hb); await pg.click(`[data-add="${hb}-0"]`); await w(500);
    ok(await pg.getByTestId('sn-ask').isVisible() && await pg.evaluate(() => document.activeElement?.id === 'sn-tach') && (await txt('[data-testid=sn-ask]')).includes(NB), `${W}: khác khách → hỏi, focus Tách phiếu riêng`);
    await kb.press('Escape'); await w(300);
    ok(await pg.getByTestId('sc-new').isVisible() && !(await pg.getByTestId('sn-ask').count()) && await pg.locator('[data-g]').count() === 1, `${W}: Esc chỉ đóng câu hỏi, món không vào`);
    await pg.click(`[data-add="${hb}-0"]`); await w(500); await kb.press('Enter'); await w(500);
    ok(await pg.locator('[data-g]').count() === 2 && /2 PHIẾU/.test(await txt('#sn-ok')) && await pg.inputValue('#sn-ph-1') === PB, `${W}: Enter = Tách phiếu riêng: 2 khối, nút LƯU & IN 2 PHIẾU`);
    await look(hw); await pg.click(`[data-add="${hw}-0"]`); await w(400);
    ok(!(await pg.getByTestId('sn-ask').count()) && /HĐ không có SĐT/.test(await txt('[data-testid=sn-note]')) && await pg.locator('[data-g="1"] [data-ti]').count() === 2, `${W}: HĐ không SĐT: vào phiếu đang mang đến, có cảnh báo, không hỏi`);
    for (const i of [0, 1, 2]) await pg.fill('#sn-t-' + i, 'Trầy');
    ok(await noX('[data-modal]'), `${W}: hộp Tiếp nhận 2 phiếu không tràn`);
    await shot('tn');
    jobs.length = 0; await pg.focus('#sn-t-0'); await kb.press('Control+Enter'); await pin(); await w(1500);
    const sa = (await call('GET', 'svc/sc?q=' + encodeURIComponent(NA))).find((x) => x.no !== old.no), sb = (await call('GET', 'svc/sc?q=' + encodeURIComponent(NB)))[0];
    ok(sa?.items.length === 1 && sa.items[0].lan === 2 && sb?.items.length === 2 && sa.logs.some((l) => l.ev === 'vuot' && /Chủ/.test(l.txt)) && sb.logs.some((l) => l.ev === 'nosdt'), `${W}: Lưu một lần ra ${sa?.no} + ${sb?.no}; đủ số lượng: nhân viên PIN Chủ; nhật ký HĐ không SĐT`);
    const tn = jobs.filter((j) => /phiếu tiếp nhận/.test(j.title));
    ok(tn.length === 2 && tn.some((j) => j.html.includes('BH lần 2')), `${W}: in 2 phiếu tiếp nhận, có "BH lần 2"`);
    await esc();
    const hist = (await call('GET', 'svc/look?q=' + encodeURIComponent(PB))).map((x) => x.hd);
    ok(hist.includes(hw), `${W}: HĐ không SĐT tra lại được theo SĐT người mang đến`);
    /* C1: nhân viên trả không mang phiếu */
    for (const a of ['kiem', 'kh']) await call('POST', `svc/sc/${sa.no}/step`, { i: 0, a });
    await open(sa.no);
    await pg.getByTestId('sc-tra').click(); await w(400);
    await pg.click('[data-rk=khong]'); await w(300);
    await pg.fill('#tr-q', sa.no + '-1'); await kb.press('Enter'); await w(300);
    await pg.click('#tr-xn'); await w(300);
    ok(/SĐT không khớp/.test(await txt('[data-testid=tr-msg]')), `${W}: in giấy khi chưa đúng SĐT → chặn`);
    await pg.fill('#tr-rp', PA); await pg.fill('#tr-rn', 'Anh Hùng ' + T);
    jobs.length = 0; await pg.click('#tr-xn'); await w(1200);
    const xn = jobs.find((j) => /giấy xác nhận/.test(j.title));
    ok(xn?.dev === 'k80' && xn.html.includes('GIẤY XÁC NHẬN NHẬN HÀNG') && xn.html.includes('Anh Hùng ' + T), `${W}: in giấy xác nhận K80 có người nhận`);
    await pg.click('#tr-ok'); await w(400);
    ok(/Chụp giấy xác nhận/.test(await txt('[data-testid=tr-msg]')), `${W}: chưa chụp giấy đã ký → chưa trả được`);
    await pg.setInputFiles('[data-testid=tr-nn-file]', await jpg()); await w(1800);
    ok(await pg.locator('#tr-zalo').isVisible() && (await txt('[data-testid=tr-z]')).includes(PA), `${W}: chụp xong: nút Gửi Zalo cho SĐT chủ phiếu`);
    const pop = ctx.waitForEvent('page', { timeout: 4000 }).catch(() => null);
    await pg.click('#tr-zalo'); const zp = await pop; await w(500);
    ok(zalo.some((u) => u.includes('zalo.me/' + PA.replace(/\D/g, ''))) && /Đã chép ảnh|đã tải ảnh/.test(await pg.evaluate(() => document.body.innerText)), `${W}: Gửi Zalo: mở Zalo theo SĐT chủ phiếu, báo đã chép / tải ảnh`);
    await zp?.close();
    await pg.check('#tr-zl'); ok(await noX('[data-modal]'), `${W}: hộp Trả khách không tràn`); await shot('tra');
    await pg.click('#tr-ok'); await pin(); await w(800);
    const s2 = (await call('GET', 'svc/sc?q=' + sa.no))[0];
    ok(s2.items[0].st === 'tra' && s2.logs.some((l) => l.ev === 'tra' && /giấy xác nhận đã ký \(1 ảnh\) · đã gửi Zalo chủ phiếu/.test(l.txt)) && s2.photos.some((p) => p.kind === 'xn'), `${W}: trả xong: nhật ký giấy xác nhận + đã gửi Zalo`);
    await pg.evaluate((no) => { location.hash = '#/dich-vu?sc=' + no; }, sa.no); await w(400); await pg.reload(); await w(1800); await esc();
    await pg.getByTestId('sc-gx').click(); await pg.click('[data-g=tra]'); await w(300); if (await pg.locator(`[data-sc="${sa.no}"]`).isVisible()) await pg.click(`[data-sc="${sa.no}"]`); await w(1000);
    await pg.locator('[data-testid=sc-recv] [data-ph] button').first().click(); await w(600);
    const capX = await txt('[data-testid=ph-cap]'); await kb.press('Escape'); await w(300);
    ok(await pg.locator('[data-testid=sc-recv] [data-ph]').count() === 1 && /giấy xác nhận/.test(capX) && /Lần 1/.test(await txt('[data-testid=sc-recv]')), `${W}: thẻ phiếu xem lại được ảnh giấy xác nhận sau khi trả`);
    /* C5: nhận về chưa ghi tiền (NV-5: Chủ nhận) → nhân viên thấy nhãn, không có ô tiền */
    const c5 = await call('POST', 'svc/sc', { name: NA, phone: PA, hen, items: [{ name: 'Máy mài DV5 ' + T, kind: 'sc', tt: 'Cũ' }] }), st = (b) => lanApi('POST', `svc/sc/${c5.no}/step`, { i: 0, ...b });
    await st({ a: 'kiem' }); await call('POST', `svc/sc/${c5.no}/step`, { i: 0, a: 'bg', cong: 100000, lk: [] }); /* DV-7: Chủ báo giá */ await st({ a: 'dong', who: '' }); const cs = (b) => call('POST', `svc/sc/${c5.no}/step`, { i: 0, ...b }); await cs({ a: 'gui', ref: xid }); await cs({ a: 've', kq: 'sua', scan: 'q' }); /* NV-5 Q4: gửi / nhận ngoài chỉ Chủ */
    await open(c5.no);
    ok(await pg.getByTestId('it-wait').isVisible() && !(await pg.locator('[data-go=cost]').count()), `${W}: nhân viên: thấy "Chưa ghi tiền hãng", không có nút ghi`);
    await ctx.close(); [ctx, pg, kb] = await mk();
    /* C4 + C5 Chủ */
    await login('Chủ');
    await call('POST', 'svc/sc', { name: NA, phone: PA, hen, items: [{ hd: ha, hdi: 0, kind: 'bh', tt: 'Cũ' }] });
    await pg.evaluate(() => { location.hash = '#/'; }); await w(600); await kb.press('Alt+J'); await w(1500);
    ok(/Chưa ghi tiền hãng/.test(await pg.locator(`[data-rid="th${c5.no}-1"], [data-rid^="g${c5.no}|"]`).innerText().catch(() => '')), `${W}: Việc cần làm: Chưa ghi tiền hãng`);
    await esc();
    const s4 = (await call('GET', 'svc/sc?q=' + encodeURIComponent(NA)))[0];
    await open(s4.no);
    ok(/cân nhắc đổi mới/.test(await txt('[data-testid=it-many]')) && (await txt('[data-testid=it-many]')).includes(old.no) && /BH lần/.test(await txt('[data-testid=it-lan]')), `${W}: thẻ món BH lần ${s4.items[0].lan}: gợi ý đổi mới / báo NCC, kèm phiếu trước`);
    ok(await noX('[data-testid=sc-det]'), `${W}: thẻ món BH nhiều lần không tràn`);
    await shot('many');
    await open(c5.no);
    await pg.click('[data-go=cost]'); await w(300); await kb.press('Control+Enter'); await w(300);
    ok(/Gõ số tiền/.test(await txt('[data-testid=c-form]')), `${W}: chưa gõ tiền → báo`);
    await pg.fill('#c-v', '80000'); await kb.press('Control+Enter'); await w(1500);
    const c6 = (await call('GET', 'svc/sc?q=' + c5.no))[0].items[0], wr = (await call('GET', 'sales/work')).rows.find((r) => r.no === c5.no + '-1');
    ok(c6.ext.cost === 80000 && !c6.ext.wait && wr?.pay === 80000 && !(await pg.locator('[data-go=cost]').count()), `${W}: Chủ ghi tiền hãng: vào sổ công, hết nút`);
    /* hạn giấy xác nhận */
    await pg.evaluate(() => { location.hash = '#/cai-dat?m=anh'; }); await w(1500); /* HT-2 C6: Ảnh sửa chữa chuyển sang nhóm Sửa chữa / BH */
    ok(await pg.inputValue('#ph-xn') === '180', `${W}: Dữ liệu & sao lưu: giấy xác nhận 180 ngày`);
    ok(await noX('[data-testid=ph-box]'), `${W}: ô hạn ảnh không tràn`);
  } catch (e) { ok(false, `${W}: lỗi ${e.message.split('\n').slice(0, 6).join(' | ')}`); await shot('err'); }
  await ctx.close();
}
await call('PUT', 'catalog/products/keo', { ...keo });
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? `dv5-real: ${fail} FAIL` : 'dv5-real: ALL PASS');
process.exit(fail ? 1 : 0);
