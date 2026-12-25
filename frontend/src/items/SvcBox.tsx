/* DV-12C1 (DUYỆT WIREFRAME DV-12, wireframe dv-11-12.html) hàng kiểu Dịch vụ — thêm / sửa: tên, nhóm, đơn vị, giá định sẵn | gõ giá lúc bán (giá gợi ý +
   giá tối thiểu), thời gian làm chuẩn, cách tính vốn (Chủ / Người nhà): theo thời gian (phút × lương / giờ người làm) · vốn cố định · trả thợ ngoài.
   Không tồn, không đổi kiểu về hàng thường (máy chủ chặn). Nhân viên tạo → chờ duyệt, không thấy ô vốn. Ctrl+Enter / Enter ở ô = Lưu. */
import { useState } from 'react';
import { cats, products } from '../data/mock';
import { autoCode } from '../lib/items';
import { saved } from '../lib/sync';
import type { Category, Product, Sv } from '../lib/types';
import { Modal, K } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { blank } from './ItemEditor';

const leaves = (cs: Category[], pre = ''): [string, string][] => cs.flatMap((c) => (c.children?.length ? leaves(c.children, pre + c.name + ' › ') : [[c.id, pre + c.name] as [string, string]]));
export const VM: Record<Sv['vm'] & string, string> = { tg: 'vốn theo thời gian', cd: 'vốn cố định', ng: 'trả thợ ngoài' };
/* cách tính đang áp (dịch vụ cũ chưa khai: như máy chủ catalog.sv_of) */
export const svOf = (p: Product): Sv => ({ pm: p.sv?.pm ?? (p.base ? 'fix' : 'go'), t: p.sv?.t ?? 0, ...(p.sv?.vm || p.costFix != null ? { vm: p.sv?.vm ?? 'cd' } : {}) });

export function SvcBox({ id, mgr, onClose, onSaved }: { id?: string; mgr: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  const ls = leaves(cats), p0 = id ? products.find((p) => p.id === id) : undefined, s0 = p0 ? svOf(p0) : { pm: 'fix' as const, t: 0, vm: 'tg' as const };
  const [name, setName] = useState(p0?.name ?? ''), [unit, setUnit] = useState(p0?.saleUnit ?? 'lần'), [pm, setPm] = useState(s0.pm), [vm, setVm] = useState(s0.vm ?? 'tg');
  const [price, setPrice] = useState<number | null>(p0?.base || null), [min, setMin] = useState<number | null>(p0?.floor || null), [t, setT] = useState<number | null>(s0.t || null), [pay, setPay] = useState<number | null>(p0?.costFix ?? null);
  const [cat, setCat] = useState(p0?.cat ?? ls.find((x) => x[0] === 'khac')?.[0] ?? ls[0]?.[0] ?? ''), [err, setErr] = useState<[string, string] | null>(null), [busy, setBusy] = useState(false);
  const bad = (f: string, m: string) => { setErr([f, m]); document.getElementById(f)?.focus(); };
  async function save() {
    if (!name.trim()) return bad('sv-n', 'Gõ tên dịch vụ');
    if (!unit.trim()) return bad('sv-u', 'Gõ đơn vị');
    if (pm === 'fix' && !price) return bad('sv-p', 'Định giá sẵn: gõ giá khách trả');
    if (pm === 'go' && min && price && min > price) return bad('sv-min', 'Giá tối thiểu không lớn hơn giá gợi ý');
    if (mgr && vm === 'cd' && pay == null) return bad('sv-c', 'Vốn cố định: gõ vốn mỗi lần');
    setBusy(true);
    const u = unit.trim(), sv: Sv = { pm, t: t ?? 0, ...(mgr ? { vm } : {}) };
    const f = { name: name.trim(), cat, base: price ?? 0, floor: pm === 'go' ? min ?? 0 : 0, sv, ...(mgr ? { costFix: vm === 'tg' ? null : pay, costMode: 'cd' } : {}) };
    let pid = id;
    if (p0) Object.assign(p0, f, { units: [{ n: u, f: 1 }], saleUnit: u, buyUnit: u, ...(mgr && p0.st === 'cho' ? { st: 'ban' } : {}) });
    else {
      pid = 'p' + Date.now();
      products.push({ ...blank(), id: pid, code: autoCode(name) === 'tự sinh' ? 'DV-' + (Date.now() % 1e6) : autoCode(name), units: [{ n: u, f: 1 }], saleUnit: u, buyUnit: u, warranty: 'Không', svc: true, ...f } as Product);
    }
    const x = await saved(pid!);
    setBusy(false);
    if (x) return bad('sv-n', x);
    onSaved(pid!);
  }
  const e = (f: string) => (err?.[0] === f ? <span className="text-[11.5px] text-danger" role="alert">{err[1]}</span> : null);
  return (
    <Modal fit size="md" title={p0 ? 'Sửa dịch vụ · ' + p0.name : 'Dịch vụ mới'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri flex-1" data-testid="sv-save" disabled={busy} onClick={() => void save()}>{busy ? 'ĐANG LƯU…' : mgr && p0?.st === 'cho' ? <>DUYỆT + LƯU<K>Ctrl+Enter</K></> : <>LƯU<K>Ctrl+Enter</K></>}</button></>}>
      <div className="grid gap-2 sm:grid-cols-2 text-[13px]" data-testid="sv-ed"
        onKeyDown={(ev) => { const tg = ev.target as HTMLInputElement; if (ev.key === 'Enter' && (ev.ctrlKey || (tg.tagName === 'INPUT' && tg.type !== 'radio'))) { ev.preventDefault(); void save(); } }}>
        <label className="min-w-0 sm:col-span-2"><span className="lbl">Tên dịch vụ *</span><input id="sv-n" className="fld" autoFocus maxLength={160} placeholder="VD: Công lắp đặt" value={name} onChange={(x) => setName(x.target.value)} />{e('sv-n')}</label>
        <label className="min-w-0"><span className="lbl">Nhóm dịch vụ</span><select id="sv-cat" className="fld" value={cat} onChange={(x) => setCat(x.target.value)}>{ls.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="min-w-0"><span className="lbl">Đơn vị</span><input id="sv-u" className="fld" maxLength={20} value={unit} onChange={(x) => setUnit(x.target.value)} />{e('sv-u')}</label>
        <fieldset className="sm:col-span-2 flex flex-wrap gap-x-4 gap-y-1 items-center min-w-0 border-0 p-0 m-0"><legend className="lbl float-left mr-2">Giá</legend>
          {(['fix', 'go'] as const).map((k) => <label key={k} className="inline-flex items-center gap-1.5 min-h-8 cursor-pointer"><input type="radio" name="sv-pm" value={k} data-pm={k} checked={pm === k} onChange={() => setPm(k)} />{k === 'fix' ? 'Định giá sẵn' : 'Gõ giá lúc bán'}</label>)}</fieldset>
        <label className="min-w-0"><span className="lbl">{pm === 'fix' ? 'Giá khách trả *' : 'Giá gợi ý'}</span><NumInput id="sv-p" money className="fld text-right num" value={price} live={setPrice} onCommit={setPrice} />{e('sv-p')}</label>
        {pm === 'go' && <label className="min-w-0"><span className="lbl">Giá tối thiểu (dưới mức cần PIN)</span><NumInput id="sv-min" money className="fld text-right num" value={min} live={setMin} onCommit={setMin} />{e('sv-min')}</label>}
        <label className="min-w-0"><span className="lbl">Thời gian làm chuẩn (phút)</span><NumInput id="sv-t" className="fld text-right num" placeholder="không bắt buộc" value={t} live={setT} onCommit={setT} /></label>
        {mgr && <fieldset className="sm:col-span-2 border border-line rounded-lg p-2 m-0 min-w-0 flex flex-col gap-1" data-testid="sv-vf"><legend className="px-1 font-semibold">Cách tính vốn (Chủ / Người nhà)</legend>
          {(['tg', 'cd', 'ng'] as const).map((k) => <label key={k} className="flex items-start gap-1.5 min-h-7 cursor-pointer"><input type="radio" name="sv-vm" value={k} data-vm={k} className="mt-0.5" checked={vm === k} onChange={() => setVm(k)} />
            <span>{k === 'tg' ? 'Theo thời gian: phút làm × lương / giờ người làm' : k === 'cd' ? 'Vốn cố định mỗi lần' : 'Trả thợ ngoài (vốn = tiền trả thợ)'}</span></label>)}
          {vm !== 'tg' && <label className="min-w-0 sm:max-w-[50%]"><span className="lbl">{vm === 'cd' ? 'Vốn mỗi lần *' : 'Trả thợ ngoài mặc định / lần'}</span><NumInput id="sv-c" money className="fld text-right num" value={pay} live={setPay} onCommit={setPay} />{e('sv-c')}</label>}
        </fieldset>}
        <p className="sm:col-span-2 text-[11.5px] text-muted m-0">Không tồn, không mã vạch, không vào Mua hàng / Kiểm kho. Bán ở POS qua hộp Thêm công (F7).{!mgr && ' Dịch vụ nhân viên tạo chờ Chủ / Người nhà duyệt; vốn do Chủ / Người nhà đặt.'}</p>
      </div>
    </Modal>
  );
}
