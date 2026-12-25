/* DT-4 đổi loại Xe ngoài ⇄ Nhà xe ở Đối tác trên MÁY CHỦ THẬT ("đồng ý" 2026-12-07, wireframe dt-4.html), 1280 / 390 / 320:
   hộp Sửa có hàng Loại (←/→), ô đổi theo loại, ô loại cũ giữ (ẩn) + dòng báo, cảnh báo vàng khi còn việc chưa xong, Ctrl+Enter lưu → nhãn đổi + toast,
   trùng SĐT nhà xe báo ngay, thợ ngoài không đổi loại, nhân viên không có Sửa, không tràn ngang. Chạy qua e2e/real.sh */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const T = Date.now() % 100000;
const add = async (b) => (await call('POST', 'sales/drivers?dt=1', b)).id;
const xe = await add({ kind: 'xe', name: 'Xe DT4 ' + T, phone: '0907' + String(T).padStart(6, '0'), plate: '51C-' + T });
await add({ kind: 'nx', name: 'Nhà xe DT4 ' + T, phone: '0906' + String(T).padStart(6, '0'), ben: 'Miền Tây' });
const th = await add({ kind: 'th', name: 'Thợ DT4 ' + T, phone: '0905' + String(T).padStart(6, '0') });
/* phiếu giao đang giao của xe → 1 việc chưa xong */
const DL = { on: true, name: 'Khách DT4 ' + T, phone: '0908' + String(T).padStart(6, '0'), addr: `${T} Lê Lợi`, note: '', fee: 0, feeBy: 'Khách', cod: true };
const b = await call('POST', 'sales/invoices', { uid: 'dt4' + T, cid: 'walk', group: 'Lẻ', lines: [{ pid: 'keo', vid: null, unit: 'lon', qty: 1, total: 24000 }], need: 24000, pay: { cod: 24000 }, discount: { type: 'vnd', val: 0 }, delivery: DL });
await call('POST', 'sales/ships', { no: b.ship, do: 'start', drv: xe });

const br = await chromium.launch();
const login = async (who, W) => {
  const pg = await (await br.newContext({ viewport: { width: W, height: 860 } })).newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(BASE + '#/'); await pg.waitForSelector('[data-testid=login]'); await pg.waitForTimeout(400);
  await pg.locator('[role=option]', { hasText: who }).click(); await pg.keyboard.type('204816', { delay: 20 });
  await pg.waitForSelector('[data-testid=login]', { state: 'detached' }); await pg.waitForTimeout(1000);
  while (await pg.locator('[data-modal]').count()) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); }
  await pg.evaluate(() => { location.hash = '#/doi-tac?xe'; }); await pg.waitForSelector('[data-testid=dt-xe]'); await pg.waitForTimeout(600);
  return { pg, errs };
};
const noX = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('[data-modal] *')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1));
const tag = (pg, id) => pg.locator(`[data-x="${id}"] .tag`).first().textContent();

for (const W of [1280, 390, 320]) {
  const { pg, errs } = await login('Chủ', W), kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
  const cur = W === 390 ? 'nx' : 'xe';
  await pg.click(`[data-ed="${xe}"]`); await pg.waitForSelector('[data-testid=xe-kind]'); await w();
  ok(await pg.getAttribute(`[data-testid=xe-kind] [data-xkind="${cur}"]`, 'aria-checked') === 'true' && await pg.locator('[data-testid=xe-kind] [role=radio]').count() === 2 && await pg.getByTestId('xe-kh').isVisible(),
    `${W}: hộp Sửa có hàng Loại 2 lựa chọn (Xe ngoài / Nhà xe), đang ${cur}, dòng "Đổi loại không đổi phiếu cũ"`);
  ok(!(await pg.getByTestId('xe-warn').count()), `${W}: chưa đổi loại → không cảnh báo`);
  await pg.focus(`[data-testid=xe-kind] [data-xkind="${cur}"]`); await kb.press(cur === 'xe' ? 'ArrowRight' : 'ArrowLeft'); await w();
  const nk = cur === 'xe' ? 'nx' : 'xe';
  ok(await pg.getAttribute(`[data-testid=xe-kind] [data-xkind="${nk}"]`, 'aria-checked') === 'true' && await pg.evaluate(() => document.activeElement?.dataset.xkind) === nk, `${W}: ←/→ đổi loại, focus theo`);
  ok(nk === 'nx' ? await pg.locator('#xe-ben').isVisible() && !(await pg.locator('#xe-plate').count()) : await pg.locator('#xe-plate').isVisible() && !(await pg.locator('#xe-ben').count()), `${W}: ô đổi theo loại (${nk === 'nx' ? 'Bến + Tuyến' : 'Biển số'})`);
  const keep = await pg.getByTestId('xe-keep').textContent().catch(() => '');
  ok(nk === 'nx' ? keep.includes('51C-' + T) : /Bến, tuyến cũ vẫn lưu/.test(keep), `${W}: ô loại cũ giữ, có dòng báo: ${keep}`);
  const wt = await pg.getByTestId('xe-warn').textContent().catch(() => '');
  ok(/Đang có 1 việc chưa xong/.test(wt), `${W}: cảnh báo vàng còn việc chưa xong: ${wt.slice(0, 60)}`);
  if (nk === 'nx') await pg.fill('#xe-tuyen', 'SG – Cần Thơ');
  ok(await noX(pg), `${W}: hộp Sửa không tràn ngang`);
  await pg.screenshot({ path: `/tmp/claude-1001/s/752695087451/scratchpad/dt4-${W}.png` });
  await pg.focus('#xe-name'); await kb.press('Control+Enter'); await pg.waitForSelector('[data-testid=xe-ed]', { state: 'detached' }); await w(500);
  const toast = (await pg.locator('[role=status]').allTextContents()).join(' ');
  ok((await tag(pg, xe)) === (nk === 'nx' ? 'Nhà xe' : 'Xe ngoài') && toast.includes(`Đã đổi Xe DT4 ${T} sang ${nk === 'nx' ? 'Nhà xe' : 'Xe ngoài'}`), `${W}: Ctrl+Enter lưu → nhãn + toast "Đã đổi … sang …"`);
  if (W === 1280) {
    const s = (await call('GET', 'sales/drivers')).find((d) => d.id === xe);
    ok(s.kind === 'nx' && s.plate === '51C-' + T && s.tuyen === 'SG – Cần Thơ' && s.mo === 1, 'máy chủ: nhà xe, biển số còn, tuyến mới, phiếu giao vẫn của xe này');
    /* trùng SĐT nhà xe khác */
    await pg.click(`[data-ed="${xe}"]`); await w();
    await pg.fill('#xe-phone', '0906' + String(T).padStart(6, '0')); await w();
    ok(/SĐT trùng nhà xe "Nhà xe DT4/.test(await pg.getByTestId('xe-dup').textContent().catch(() => '')), '1280: SĐT trùng nhà xe khác báo ngay trong hộp');
    await kb.press('Escape'); await w();
    /* thợ ngoài */
    await pg.click('[data-xk=th]'); await w(); await pg.click(`[data-ed="${th}"]`); await w();
    ok(await pg.getByTestId('xe-th').isVisible() && !(await pg.getByTestId('xe-kind').count()), '1280: thợ ngoài: "không đổi loại", không có hàng chọn');
    await kb.press('Escape'); await w();
    /* + Thêm vẫn 3 loại */
    await pg.click('[data-xk=""]'); await w(); await pg.getByTestId('xe-add').click(); await w();
    ok(await pg.locator('[data-testid=xe-kind] [role=radio]').count() === 3 && !(await pg.getByTestId('xe-kh').count()), '1280: + Thêm vẫn chọn 3 loại, không có dòng "đổi loại"');
    await kb.press('Escape'); await w();
  }
  ok(!errs.length, `${W}: không lỗi JS ${errs.join(' | ')}`);
  await pg.context().close();
}
{ /* nhân viên */
  const { pg } = await login('Lan', 390);
  ok(await pg.locator(`[data-x="${xe}"]`).count() === 1 && !(await pg.locator('[data-ed]').count()), 'nhân viên: thấy danh sách, không có Sửa');
  const r = await (await asUser('Lan')).call('PUT', 'sales/drivers/' + xe, { kind: 'xe' }).then(() => 200, (e) => (/403/.test(String(e)) ? 403 : String(e)));
  ok(r === 403, 'nhân viên gọi thẳng đổi loại → 403');
}
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
