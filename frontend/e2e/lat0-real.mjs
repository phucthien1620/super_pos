/* Lát 0 với máy chủ THẬT (DUYỆT WIREFRAME Hàng hoá · Lát 0; "đồng ý T-1…T-6"): thuộc tính mới (mã đặt tay), lưu trữ, xoá lưu máy chủ, tải lại còn nguyên;
   máy chủ chặn xoá thuộc tính đang dùng + chặn trùng mã mới (không tin giao diện). Thuộc tính là ví dụ. Chạy qua e2e/real.sh. */
import { chromium } from 'playwright';
import { asUser, BASE } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const defs = async () => (await call('GET', 'catalog')).attrDefs;
const br = await chromium.launch(), pg = await br.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
await pg.goto(BASE + '#/');
await pg.waitForSelector('[data-testid=login]');
await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
await pg.waitForSelector('[data-pid]'); await w(500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
const tt = async () => { await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(800); await kb.press('Alt+2'); await w(); };
await tt();
/* thuộc tính mới, mã đặt tay */
await kb.press('Alt+a'); await w();
await pg.fill('#na-lb', 'Áp lực Lát 0 (bar)'); await pg.fill('#na-v', '370w, 1.60, 16'); await w();
await pg.fill('[data-testid=na-pv] input[aria-label="Mã 16"]', 'x16'); await pg.locator('[data-testid=na-pv] input[aria-label="Mã 16"]').blur(); await w();
await pg.click('#na-ok'); await w(1500);
let a = (await defs()).find((x) => x.label === 'Áp lực Lát 0 (bar)');
ok(a && a.values.join() === '1.6,16,370W' && a.codes?.['16'] === 'X16', 'thuộc tính mới lưu máy chủ: giá trị chuẩn hoá, mã đặt tay X16 · ' + JSON.stringify(a));
/* lưu trữ thuộc tính đang dùng */
const used = (await defs()).find((x) => x.key === 'phi');
await pg.click('tr[data-tt="phi"] [data-testid=tt-arch]'); await w(1500);
ok((await defs()).find((x) => x.key === 'phi')?.arch === true, 'lưu trữ lưu máy chủ');
await pg.reload(); await w(1500); await tt();
ok(!(await pg.locator('tr[data-tt="phi"]').count()) && /\(1\)/.test(await pg.textContent('[data-testid=tt-archf]')), 'tải lại: vẫn lưu trữ');
await pg.click('[data-testid=tt-archf]'); await w(); await pg.click('tr[data-tt="phi"] [data-testid=tt-unarch]'); await w(1500);
ok(!(await defs()).find((x) => x.key === 'phi')?.arch, 'khôi phục lưu máy chủ');
await pg.click('[data-testid=tt-actf]'); await w();
/* xoá thuộc tính chưa dùng */
await pg.click(`tr[data-tt="${a.key}"] [data-testid=tt-del]`); await w(1500);
ok(!(await defs()).some((x) => x.key === a.key), 'xoá thuộc tính chưa dùng lưu máy chủ');
/* máy chủ tự kiểm */
const all = await defs();
const r1 = await call('PUT', 'catalog/settings/attrDefs', all.filter((x) => x.key !== 'phi')).catch((e) => e);
ok(/chỉ lưu trữ/.test(String(r1?.message ?? r1)), 'máy chủ chặn xoá thuộc tính đang dùng: ' + String(r1?.message ?? r1).slice(0, 80));
const r2 = await call('PUT', 'catalog/settings/attrDefs', all.map((x) => (x.key === used.key ? { ...x, values: [...x.values, 'X' + x.values[0]], codes: { ...x.codes, ['X' + x.values[0]]: x.codes?.[x.values[0]] || x.values[0].replace(/\./g, '') } } : x))).catch((e) => e);
ok(/cùng mã/.test(String(r2?.message ?? r2)), 'máy chủ chặn trùng mã mới: ' + String(r2?.message ?? r2).slice(0, 80));
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
