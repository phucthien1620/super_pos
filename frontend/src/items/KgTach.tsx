/* CN-1 W3: Hàng hoá › ⋯ › "Tách cân nặng từ Thông số / Tên…" (như Tách kích thước): gợi ý hàng chưa có, duyệt từng dòng, sửa số trước khi áp */
import { useState } from 'react';
import { products } from '../data/mock';
import { setKg } from '../lib/items';
import { kgGuess, kgTxt } from '../lib/kg';
import type { Product } from '../lib/types';
import { Modal } from '../ui/Modal';
import { KgIn } from './KgIn';

const FROM = { spec: 'Thông số', name: 'Tên', alias: 'Tên phụ' } as const;
export function KgTach({ ps, onClose, onDone }: { ps: Product[]; onClose: () => void; onDone: (m: string, undo: () => void) => void }) {
  const [cs] = useState(() => ps.flatMap((p) => { const g = kgGuess(p); return g ? [{ p, ...g }] : []; }));
  const [off, setOff] = useState<Record<string, boolean>>({}), [v, setV] = useState<Record<string, number | null>>({});
  const use = cs.filter((c) => !off[c.p.id] && (v[c.p.id] ?? c.v));
  const ok = () => {
    const old = use.map((c) => ({ p: c.p, kg: c.p.units[0].kg }));
    for (const c of use) setKg(c.p, null, v[c.p.id] ?? c.v);
    onClose();
    onDone(`Đã thêm cân nặng cho ${use.length} hàng (chỉ để chở). Giá, tồn, chứng từ không đổi.`, () => old.forEach((o) => setKg(o.p, null, o.kg ?? null)));
  };
  return <Modal ce fit size="lg" title="Tách cân nặng từ Thông số / Tên" onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri" id="kt-ok" disabled={!use.length} onClick={ok}>Áp {use.length} hàng đã chọn</button></>}>
    <div onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey && use.length) { e.preventDefault(); ok(); } }}>
      <p className="text-[12px] text-muted mt-0">Chỉ hàng <b>chưa có</b> cân nặng và phải gõ tay{ps.length < products.length ? ' trong danh sách đang lọc' : ''}. Số lấy từ tên bao bì ("bao 40kg") là hàng tịnh; cả bì gõ ở hồ sơ khi cân.</p>
      {cs.length ? <div className="overflow-auto max-h-[55vh] border border-line rounded-lg"><table className="stk w-max min-w-full text-[12.5px]" data-testid="kg-tach"><thead><tr className="text-left text-[11.5px] text-muted">
        <th className="px-2 py-1"><input type="checkbox" aria-label="Chọn tất cả" checked={cs.every((c) => !off[c.p.id])} onChange={(e) => setOff(e.target.checked ? {} : Object.fromEntries(cs.map((c) => [c.p.id, true])))} /></th>
        {['Hàng', 'Lấy từ', 'Gợi ý (kg tịnh)'].map((h) => <th key={h} className="px-2 py-1 font-medium">{h}</th>)}</tr></thead>
        <tbody>{cs.map((c) => <tr key={c.p.id} data-pid={c.p.id} className="border-t border-line">
          <td className="px-2 py-1"><input type="checkbox" aria-label={'Áp ' + c.p.name} checked={!off[c.p.id]} onChange={(e) => setOff({ ...off, [c.p.id]: !e.target.checked })} /></td>
          <td className="px-2 py-1 [overflow-wrap:anywhere] max-w-[260px]">{c.p.name}</td><td className="px-2 py-1">{FROM[c.from]} "{c.hit}"</td>
          <td className="px-2 py-1 whitespace-nowrap"><KgIn id={'kt-' + c.p.id} label={'Cân nặng ' + c.p.name} v={v[c.p.id] === undefined ? c.v : v[c.p.id]} set={(x) => setV({ ...v, [c.p.id]: x })} />
            <span className="text-muted ml-1">kg / {c.p.units[0].n}{(v[c.p.id] ?? c.v) ? ` · ${kgTxt((v[c.p.id] ?? c.v)!)}` : ''}</span></td></tr>)}</tbody></table></div>
        : <p className="text-muted text-center py-6" data-testid="kg-tach-none">Không có hàng nào chưa có cân nặng mà Thông số / Tên có số kg / g.</p>}
    </div>
  </Modal>;
}
