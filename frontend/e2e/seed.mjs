/* Dữ liệu mẫu cho e2e máy chủ thật (gọi API như Chủ): nhóm, thuộc tính, nhóm giá, 3 hàng, tồn đầu */
import { request } from 'playwright';

export const BASE = process.env.REAL_URL || 'http://localhost:4174/';
export async function asUser(name, pin = '204816') {
  const rq = await request.newContext({ baseURL: BASE });
  const u = (await (await rq.get('api/v1/auth/users')).json()).find((x) => x.name === name);
  const r = await (await rq.post('api/v1/auth/pin', { data: { user: u.id, pin } })).json();
  const call = async (method, path, data) => {
    const res = await rq.fetch('api/v1/' + path, { method, data, headers: { Authorization: 'Bearer ' + r.access } });
    if (!res.ok()) throw new Error(`${method} ${path} → ${res.status()} ${await res.text()}`);
    return res.status() === 204 ? null : res.json();
  };
  return { call, me: r.user, rq, tok: r.access }; /* rq + tok: gửi file (multipart) / nhận file nhị phân */
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { call } = await asUser('Chủ');
  await call('PUT', 'catalog/cats', [{ id: 'dn', name: 'Điện nước', children: [{ id: 'dn-ong', name: 'Ống nhựa' }, { id: 'dn-van', name: 'Van & phụ kiện' }] }, { id: 'son', name: 'Sơn', cfg: { small: [{ at: 0.1, pct: 40 }, { at: 0.5, pct: 10 }] } }]);
  await call('PUT', 'catalog/settings/attrDefs', [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: [] }]);
  await call('PUT', 'catalog/settings/groups', [{ n: 'Thợ', k: 0.95 }, { n: 'Đại lý', k: 0.9 }]);
  const P = (o) => ({ alias: '', spec: '', brand: '', units: [{ n: 'cái', f: 1 }], saleUnit: 'cái', buyUnit: 'cái', warranty: 'Không', gp: {}, floor: 0, ...o });
  await call('POST', 'catalog/products', P({ id: 'keo', code: 'KEO-100', name: 'Keo dán ống', cat: 'dn-van', barcode: '0893100000001', base: 24000, floor: 22000, costFix: 17300,
    units: [{ n: 'lon', f: 1 }, { n: 'thùng', f: 24 }], saleUnit: 'lon', buyUnit: 'thùng', gp: { 'Thợ': { p: 22800 } } }));
  await call('POST', 'catalog/products', P({ id: 'bang', code: 'BKN-10', name: 'Băng keo non', cat: 'dn-van', base: 6000, costFix: 3700, units: [{ n: 'cuộn', f: 1 }], saleUnit: 'cuộn', buyUnit: 'cuộn' }));
  await call('POST', 'catalog/products', P({ id: 'ong', code: 'PVC-BM', name: 'Ống PVC Bình Minh', cat: 'dn-ong', base: 0, units: [{ n: 'cây', f: 1 }], saleUnit: 'cây', buyUnit: 'cây',
    variants: { attrs: [{ key: 'phi', label: 'Đường kính (Ø)', pre: 'Ø', values: ['21', '27'] }], price: { 21: 38000, 27: 52000 }, stock: { 21: 0, 27: 0 }, cost: { 21: 26600 } } }));
  /* UOM-16: xăng khai mốc bằng tiền (1 xị = 10.000, ½ lít = 18.000 → %) */
  await call('POST', 'catalog/products', P({ id: 'xang', code: 'XT-20', name: 'Xăng thơm pha sơn', cat: 'son', base: 27000, units: [{ n: 'lít', f: 1 }], saleUnit: 'lít', buyUnit: 'lít',
    small: [{ at: 0.25, pct: (10000 / 6750 - 1) * 100 }, { at: 0.5, pct: (18000 / 13500 - 1) * 100 }] }));
  await call('POST', 'inventory/adjust', { why: 'Tồn đầu (e2e)', lines: [{ pid: 'keo', v: 36 }, { pid: 'bang', v: 50 }, { pid: 'ong', vid: '21', v: 64 }] });
  console.log('seed ok');
}
