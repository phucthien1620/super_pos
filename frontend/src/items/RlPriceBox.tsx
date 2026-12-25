/* RL-1 W3 (wireframe ra-le.html): nguồn đổi giá bán / tên → gợi ý giá (giữ tỉ lệ cũ từng cỡ, tròn lên 1.000) và tên các cỡ; người duyệt. "Để sau" → nhắc ở hộp Ra lẻ (máy này). */
import { useState } from 'react';
import { byId } from '../data/mock';
import { fmt } from '../lib/pricing';
import { rlDue, rlDueSet, rlName, rlOf, rlSug } from '../lib/rl';
import { vnE } from '../lib/items';
import { saved } from '../lib/sync';
import type { Product } from '../lib/types';
import { Modal, K } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';

export function RlPriceBox({ src0, id, onClose, toast }: { src0: Product; id: string; onClose: () => void; toast: (t: string) => void }) {
  const src = byId(id), due = rlDue()[id] ?? {};
  const rows = [...rlSug(src0, src), ...rlOf(src).filter((p) => due[p.id] != null && !rlSug(src0, src).some((x) => x.p === p)).map((p) => ({ p, old: p.base, sug: due[p.id] }))];
  const ren = src0.name !== src.name;
  const [v, setV] = useState<Record<string, number>>(() => Object.fromEntries(rows.map((r) => [r.p.id, r.sug]))), [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(rows.map((r) => [r.p.id, true])));
  const [nm, setNm] = useState(ren), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const nn = (p: Product) => rlName(src, p.cb!.rln ?? '', p.cb!.rlv ? vnE(src, p.cb!.rlv) : '');
  const apply = async () => {
    setBusy(true); let n = 0;
    for (const p of rlOf(src)) {
      const pr = on[p.id] && v[p.id] ? v[p.id] : null, nw = nm && ren ? nn(p) : null;
      if (pr == null && !nw) continue;
      if (pr != null) p.base = pr; if (nw) p.name = nw;
      const m = await saved(p.id); if (m) { setErr(`${p.name}: ${m}`); setBusy(false); return; } n++;
    }
    rlDueSet(id, null); setBusy(false); toast(`Đã cập nhật ${n} cỡ ra lẻ theo ${src.name}`); onClose();
  };
  const later = () => { rlDueSet(id, Object.fromEntries(rows.filter((r) => on[r.p.id]).map((r) => [r.p.id, v[r.p.id]]))); toast(`${rows.length} cỡ ra lẻ chưa theo giá mới — nhắc ở hộp Ra lẻ của ${src.name}`); onClose(); };
  return (
    <Modal ce fit size="md" title={`Ra lẻ theo ${src.name}`} onClose={later}
      footer={<><button className="btn" data-testid="rlp-later" onClick={later}>Để sau</button><button className="btn pri" id="rlp-ok" disabled={busy} onClick={() => void apply()}>Áp đã chọn<K>Enter</K></button></>}>
      <div className="flex flex-col gap-2 text-[12.5px]" data-testid="rlp" onKeyDown={(e) => { if (e.key === 'Enter' && !(e.target as HTMLElement).matches('button')) { e.preventDefault(); void apply(); } }}>
        {rows.length > 0 && <><p className="m-0">{src0.base !== src.base ? <>Giá bán nguồn đổi {fmt(src0.base)} → <b>{fmt(src.base)}</b>. </> : src.variants ? 'Giá loại của nguồn đổi. ' : ''}Gợi ý giữ tỉ lệ cũ của từng cỡ, tròn lên 1.000:</p>
          <div className="overflow-x-auto min-w-0"><table className="w-full min-w-[360px]"><thead><tr className="text-left text-muted border-b border-line"><th className="py-1 font-medium">Cỡ</th><th className="font-medium text-right">Cũ</th><th className="font-medium text-right">Mới</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.p.id} className="border-b border-line"><td className="py-1"><label className="flex items-center gap-1.5 max-sm:min-h-11"><input type="checkbox" checked={!!on[r.p.id]} onChange={(e) => setOn({ ...on, [r.p.id]: e.target.checked })} />{r.p.name}</label></td>
              <td className="text-right num">{fmt(r.old)}</td><td className="text-right"><NumInput money className="fld !h-8 !w-28 text-right num" aria-label={'Giá mới ' + r.p.name} value={v[r.p.id] ?? null} onCommit={(x) => setV({ ...v, [r.p.id]: x ?? 0 })} live={(x) => setV((o) => ({ ...o, [r.p.id]: x ?? 0 }))} /></td></tr>)}</tbody></table></div></>}
        {ren && <label className="flex items-start gap-2"><input type="checkbox" id="rlp-nm" checked={nm} onChange={(e) => setNm(e.target.checked)} /><span>Đổi tên các cỡ theo tên nguồn mới (VD "{rlOf(src)[0] ? nn(rlOf(src)[0]) : ''}")</span></label>}
        <p className="text-[11.5px] text-muted m-0">Cỡ đổi giá tự vào Cần in lại tem kệ. Vốn cỡ không cần đổi: mỗi lần ra lẻ tính theo vốn nguồn lúc đó.</p>
        {err && <p className="m-0 text-danger" role="alert">{err}</p>}
      </div>
    </Modal>
  );
}
