/* WIN-1 đợt 2 · Sao lưu ngay + khôi phục trên MÁY CHỦ WINDOWS (dịch vụ SuperPOS, chạy qua .github/workflows/windows.yml):
   node e2e/win2-real.mjs truoc → Sao lưu ngay (backend → bkreq → vòng sao lưu backup.py), thêm 1 hàng, in "MADE <file>"
   (workflow chạy: spos_win.py khoiphuc <file> --yes)
   node e2e/win2-real.mjs sau   → hàng thêm sau bản sao lưu đã mất, có bản truoc-khoiphuc */
import { asUser } from './seed.mjs';

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const { call } = await asUser('Chủ');
const has = async () => (await call('GET', 'catalog/products?ids=win2kp')).length > 0;

if (process.argv[2] === 'truoc') {
  const r = await call('POST', 'system/backups', {});
  ok(/^tay-\d{8}-\d{6}\.sql\.gz$/.test(r.made || ''), `Sao lưu ngay: ${r.made}`);
  ok(r.on && r.ok && r.list.some((x) => x.f === r.made), 'Dữ liệu & sao lưu: thấy bản vừa tạo, trạng thái xanh');
  await call('POST', 'catalog/products', { id: 'win2kp', code: 'WIN2-KP', name: 'Hàng thêm sau sao lưu', cat: 'dn-van', alias: '', spec: '', brand: '',
    units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, base: 1000 });
  ok(await has(), 'thêm hàng sau khi sao lưu');
  console.log('MADE ' + r.made);
} else {
  ok(!(await has()), 'sau khôi phục: hàng thêm sau bản sao lưu không còn');
  ok((await call('GET', 'catalog/products?ids=keo')).length === 1, 'sau khôi phục: dữ liệu mẫu (keo) còn nguyên');
  const g = await call('GET', 'system/backups');
  ok(g.list.some((x) => /^truoc-khoiphuc-/.test(x.f)), 'có bản truoc-khoiphuc (tự sao lưu trước khi ghi đè)');
}
console.log(fail ? `FAILS: ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
