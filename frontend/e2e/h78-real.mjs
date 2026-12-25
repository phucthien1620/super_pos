/* H7 Mã số + H8 mã vạch với máy chủ THẬT ("đồng ý T-1…T-6"): máy chủ cấp Mã số + mã tự sinh (mặc định 20, GH-PUB) khi tạo hàng (kể cả hàng mới trên POS),
   lưu mã hãng theo hàng / loại + đơn vị, tải lại còn nguyên, quét ở POS ra đúng hàng · loại · đơn vị, máy chủ tự chặn trùng (không tin giao diện),
   tiền tố chỉ Chủ đổi và chỉ áp cho mã cấp sau. Hàng là ví dụ. Chạy qua e2e/real.sh. */
import { chromium } from 'playwright';
import { asUser, BASE, edPg } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ'), nha = await asUser('Cô Hoa');
const P = async (id) => (await call('GET', 'catalog')).products.find((p) => p.id === id || p.name === id);
const br = await chromium.launch(), pg = await edPg(br, { viewport: { width: 1440, height: 900 } }), errs = [];
pg.on('pageerror', (e) => errs.push(e.message));
const kb = pg.keyboard, w = (t = 300) => pg.waitForTimeout(t);
const txt = async (s) => ((await pg.locator(s).first().textContent()) ?? '').replace(/\s+/g, ' ');
const login = async () => {
  await pg.waitForSelector('[data-testid=login], [data-pid]');
  if (await pg.locator('[data-testid=login]').count()) { /* tải lại trang còn phiên (cookie làm mới) thì không hỏi PIN */
    await pg.locator('[role=option]', { hasText: 'Chủ' }).click(); await kb.type('204816', { delay: 20 }); await pg.waitForSelector('[data-testid=login]', { state: 'detached' });
  }
  await pg.waitForSelector('[data-pid]'); await w(500); while (await pg.locator('[data-modal]').count()) { await kb.press('Escape'); await w(); }
};
const open = async (q) => { await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(800); await pg.fill('#q', q); await w(); await pg.press('#q', 'Enter'); await w(600); };
const lines = () => pg.evaluate(() => [...document.querySelectorAll('[data-testid=line]')].map((x) => x.querySelector('[data-testid=ln-name]').textContent.replace(/—.*/, '').trim() + '|' + (x.querySelector('[data-testid=ln-per] select')?.value ?? x.querySelector('[data-testid=ln-per]').textContent.replace('/', '').trim())));
const scan = async (c) => { await pg.evaluate(() => { location.hash = '#/'; }); await pg.waitForSelector('#q'); await w(400); await pg.fill('#q', c); await kb.press('Enter'); await w(500); };
await pg.goto(BASE + '#/'); await login();

/* T-1: hàng dữ liệu mẫu đã có Mã số + mã tự sinh do máy chủ cấp */
let keo = await P('keo'), ong = await P('ong');
ok(/^HH\d{5}$/.test(keo.no) && keo.bars.some((b) => b.src === 'hang' && b.c === '0893100000001') && keo.bars.some((b) => b.src === 'auto' && b.c.startsWith('20')), 'máy chủ: Keo có Mã số + mã hãng + mã tự sinh 20 · ' + keo.no);
ok(ong.variants.no['21'] === 1 && ong.variants.no['27'] === 2 && ong.bars.filter((b) => b.src === 'auto').map((b) => b.k).join().startsWith('21,27'), /* bộ khác chạy trước có thể thêm loại */ `máy chủ: số loại theo thứ tự khai, mỗi loại một mã tự sinh (${JSON.stringify(ong.variants.no)} · ${ong.bars.filter((b) => b.src === 'auto').map((b) => b.k).join()})`);

/* hồ sơ: thêm mã thùng → lưu máy chủ */
await open(keo.no); /* tìm theo Mã số: bộ nhập file chạy trước có thể thêm hàng tên giống */
ok(await txt('[data-testid=e-no]') === keo.no, 'hồ sơ hiện Mã số máy chủ cấp');
await pg.fill('#e-bar-in', '8930000000999'); await kb.press('Enter'); await w();
await pg.selectOption('[aria-label="Đơn vị của mã 8930000000999"]', 'thùng'); await w();
await kb.press('Control+Enter'); await w(1800);
keo = await P('keo');
ok(keo.bars.some((b) => b.c === '8930000000999' && b.u === 'thùng' && b.src === 'hang' && b.k === ''), 'máy chủ: mã hãng mới gắn đơn vị thùng');
/* mã theo loại */
await open(ong.no);
const i = await pg.evaluate(() => +(document.querySelector('[data-testid=v-t] tr[data-k="21"] [id^=ex-]')?.id.split('-')[1] ?? -1));
await pg.click('#ex-' + i); await w();
await pg.fill(`#d${i}-bar-in`, '8936012345688'); await kb.press('Enter'); await w();
await kb.press('Control+Enter'); await w(1800);
ong = await P('ong');
ok(ong.bars.some((b) => b.c === '8936012345688' && b.k === '21' && b.u === 'cây'), 'máy chủ: mã hãng của loại Ø21');

/* tải lại: còn nguyên, POS quét ra đúng */
await pg.evaluate(() => { location.hash = '#/'; }); await pg.reload(); await login();
await scan('8930000000999');
ok((await lines()).includes('Keo dán ống|thùng'), 'tải lại → quét mã thùng → 1 thùng Keo');
await scan('8936012345688');
ok((await lines()).includes('Ống PVC Bình Minh Ø21|cây'), 'quét mã loại → đúng loại Ø21 · ' + (await lines()).join(' / ') + ' · ' + (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' '));
await scan(ong.bars.find((b) => b.k === '27' && b.src === 'auto').c);
ok((await lines()).includes('Ống PVC Bình Minh Ø27|cây'), 'quét mã tự sinh của loại Ø27 → đúng loại');

/* hàng mới trên POS: máy chủ cấp Mã số + mã tự sinh, máy nhận lại */
await pg.getByRole('button', { name: 'Hàng mới' }).click(); await w();
await pg.locator('#np-name').fill('Van góc H8'); await pg.locator('#np-price').fill('55000');
await pg.fill('#np-cat', 'van phu kien'); await pg.waitForTimeout(300); await pg.keyboard.press('Enter'); /* 2026-12-02 gõ tìm nhóm */ await pg.getByLabel('Thêm 1 vào giỏ ngay sau khi tạo').uncheck();
await kb.press('Control+Enter'); await w(2000);
const vg = await P('Van góc H8');
ok(/^HH\d{5}$/.test(vg?.no) && vg.bars.length === 1 && vg.bars[0].src === 'auto' && vg.barcode === vg.bars[0].c, 'máy chủ: hàng mới trên POS có Mã số + mã tự sinh (không còn mã 20… ngẫu nhiên)');
await scan(vg.no);
ok((await lines()).includes('Van góc H8|cái'), 'gõ Mã số hàng vừa tạo (máy đã nhận số máy chủ cấp) → vào giỏ · ' + (await lines()).join(' / ') + ' · ' + (await pg.locator('[role=status], [data-testid=toast-err]').allTextContents()).join(' '));

/* máy chủ tự chặn trùng, tiền tố chỉ Chủ */
const dup = await call('POST', 'catalog/products', { id: 'x', code: 'XDUP', name: 'Trùng', cat: 'dn-van', barcode: '8936012345688', base: 1, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' }).catch((e) => e.message);
ok(/400/.test(dup) && /Ống PVC Bình Minh/.test(dup), 'máy chủ chặn mã vạch trùng (gọi thẳng API)');
const r403 = await nha.call('PUT', 'catalog/settings/codes', { noPre: 'SP', barPre: '282' }).catch((e) => e.message);
ok(/403/.test(r403), 'Người nhà không đổi được tiền tố (máy chủ chặn)');
await pg.evaluate(() => { location.hash = '#/hang-hoa'; }); await w(800);
await pg.click('#b-more'); await w(); await pg.click('#b-codecfg'); await w();
await pg.fill('#cf-bar', '282'); await kb.press('Enter'); await w(1200);
ok((await call('GET', 'catalog')).codes.barPre === '282', 'Chủ đổi tiền tố mã vạch 282 → lưu máy chủ');
await call('POST', 'catalog/products', { id: 'h8b', code: 'H8B', name: 'Sau đổi tiền tố', cat: 'dn-van', base: 1, units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái' });
ok((await P('h8b')).barcode.startsWith('282') && (await P('keo')).bars.some((b) => b.src === 'auto' && b.c.startsWith('20')), 'hàng tạo sau dùng 282; mã đã cấp giữ nguyên 20');
await call('PUT', 'catalog/settings/codes', { noPre: 'HH', barPre: '20' });
ok(!errs.length, 'không lỗi JS ' + errs.join(' | '));
await br.close();
console.log(fail ? 'FAILS: ' + fail : 'ALL PASS');
process.exit(fail ? 1 : 0);
