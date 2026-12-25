/* DV-12C3 + C4 hộp "Thêm công" (DUYỆT WIREFRAME DV-12, dv-11-12.html; thay "Công ngoài DM" LT-1C3). F10 mở (Theo code: F7 đang là Giữ bill).
   Gom công định giá sẵn / gõ giá + "Công ngoài danh mục" (cuối). ↑ ↓ Enter chọn, Esc đóng. Chọn người làm + thời gian thực tế (điền sẵn thời gian chuẩn).
   Chủ / Người nhà: ô vốn gợi ý = phút × lương / giờ người làm (Chủ thấy cách tính, Người nhà chỉ thấy số), sửa được; để trống = chốt sau ở Bổ sung vốn.
   Nhân viên: không thấy vốn / lương; công gõ giá / ngoài danh mục → Bổ sung vốn (máy chủ quyết, sales/work._von). Vốn chốt lúc bán. */
import { useMemo, useState } from 'react';
import { cats, products } from '../data/mock';
import { autoCode } from '../lib/items';
import { fmt } from '../lib/pricing';
import { match } from '../lib/search';
import { saved } from '../lib/sync';
import type { Product, Who } from '../lib/types';
import { blank } from '../items/ItemEditor';
import { svOf } from '../items/SvcBox';
import { SYS } from '../items/SvcTab';
import { K, Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { usePos } from './usePos';
import { kindOf, usePpl } from './WhoModal';

const KHAC = () => cats.flatMap(function f(c): string[] { return c.children?.length ? c.children.flatMap(f) : [c.id]; }).find((x) => x === 'khac') ?? cats[0]?.id ?? '';
type Op = { p: Product } | { ad: true };
export function SvcPick({ q0 = '', me, onClose }: { q0?: string; me: string; onClose: () => void }) {
  const pos = usePos(), mgr = pos.role !== 'nv', chu = pos.role === 'chu', ppl = usePpl().data;
  const [q, setQ] = useState(q0), [hi, setHi] = useState(0), [sel, setSel] = useState<Op | null>(null);
  const [name, setName] = useState(q0), [price, setPrice] = useState<number | null>(null), [who, setWho] = useState(''), [tm, setTm] = useState<number | null>(null);
  const [v, setV] = useState<number | null>(null), [vEd, setVEd] = useState(false), [keep, setKeep] = useState(false), [err, setErr] = useState<[string, string] | null>(null), [busy, setBusy] = useState(false);
  const ops: Op[] = useMemo(() => [...products.filter((p) => p.svc && !SYS.includes(p.id) && p.st === 'ban' && (!q.trim() || match(q, p.name + ' ' + p.code)))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi')).map((p) => ({ p })), { ad: true as const }], [q]);
  const h = Math.min(hi, ops.length - 1);
  const users = ppl?.users ?? [], parts = ppl?.partners ?? [], wg = (id: string) => users.find((u) => u.id === id)?.wg ?? ppl?.wg ?? 0;
  const p = sel && 'p' in sel ? sel.p : null, s = p ? svOf(p) : null, ext = who.startsWith('x:');
  /* vốn gợi ý / lần (như máy chủ): đối tác ngoài = tiền trả mặc định · cố định = vốn mỗi lần · theo thời gian = phút × lương / giờ */
  const sug = (w = who, t = tm): { v: number | null; h: string } => {
    if (w.startsWith('x:')) return { v: p?.costFix ?? null, h: 'tiền trả thợ ngoài / lần' };
    if (s?.vm === 'cd' || (s?.vm === 'ng' && !w.startsWith('u:'))) return { v: p?.costFix ?? null, h: s.vm === 'cd' ? 'vốn cố định' : 'trả thợ ngoài mặc định' };
    if (!t) return { v: null, h: 'gõ thời gian để gợi ý' };
    const g = wg(w), x = Math.round((t * g) / 60);
    return { v: x, h: chu ? `${t} phút × ${fmt(g)}/giờ` : 'gợi ý theo thời gian' };
  };
  const pick = (o: Op) => {
    const pp = 'p' in o ? o.p : null, ss = pp ? svOf(pp) : null, w0 = users.find((u) => u.name === me)?.id ?? '', t0 = ss?.t || null;
    setSel(o); setErr(null); setName('ad' in o ? q.trim() : ''); setPrice(pp ? pp.base || null : null); setWho(w0); setTm(t0); setVEd(false); setKeep(false);
    setV(mgr ? sug(w0, t0).v : null);
    setTimeout(() => document.getElementById('ad' in o ? 'tc-ad' : ss?.pm === 'go' ? 'tc-pr' : 'tc-tm')?.focus(), 20);
  };
  const re = (w: string, t: number | null) => { if (mgr && !vEd) setV(sug(w, t).v); };
  const bad = (f: string, m: string) => { setErr([f, m]); document.getElementById(f)?.focus(); };
  async function ok() {
    if (!sel) return;
    const ad = 'ad' in sel, nm = name.trim();
    if (ad && !nm) return bad('tc-ad', 'Gõ tên công');
    if (!price || price <= 0) return bad('tc-pr', 'Gõ giá khách trả');
    const nn = [...users, ...parts].find((x) => x.id === who)?.name ?? '';
    const w: Who = { w: who, n: nn, tm, ...(mgr ? (ext ? (v != null ? { pay: v } : {}) : { v }) : {}) };
    if (ad && keep) { /* Chủ / Người nhà lưu thành dịch vụ trong danh mục (LT-1C3), định giá sẵn theo giá vừa gõ */
      setBusy(true);
      const pid = 'p' + Date.now();
      products.push({ ...blank(), id: pid, code: autoCode(nm) === 'tự sinh' ? 'DV-' + (Date.now() % 1e6) : autoCode(nm), name: nm, cat: KHAC(), base: price, floor: 0, units: [{ n: 'lần', f: 1 }],
        saleUnit: 'lần', buyUnit: 'lần', warranty: 'Không', svc: true, sv: { pm: 'fix', t: tm ?? 0, vm: 'tg' } } as Product);
      const x = await saved(pid); setBusy(false);
      if (x) return bad('tc-ad', x);
      pos.addSvc(pid, { who: w }); pos.toast(`Đã lưu công "${nm}" vào danh mục và thêm vào giỏ`); onClose(); return;
    }
    const dv = ad ? products.find((x) => x.id === 'dv-khac') : p;
    if (!dv) { pos.toast('Chưa có dịch vụ gõ giá (Công lắp / sửa (khác))'); return; }
    pos.addSvc(dv.id, { who: w, ...(ad ? { price, note: nm.slice(0, 200), ad: true, ok: true } : s?.pm === 'go' ? { price, ok: price >= (p?.floor ?? 0) } : {}) });
    pos.toast(`Thêm công: ${ad ? nm : p!.name}${!mgr && (ad || s?.pm === 'go') ? ' · vốn: Chủ / Người nhà chốt sau' : mgr && v == null ? ' · vốn: chốt sau ở Bổ sung vốn' : ''}`);
    onClose();
  }
  const e = (f: string) => (err?.[0] === f ? <span className="text-[11.5px] text-danger" role="alert">{err[1]}</span> : null);
  const g = sug();
  return (
    <Modal ce size="md" title={sel ? ('ad' in sel ? 'Thêm công · ngoài danh mục' : 'Thêm công · ' + sel.p.name) : 'Thêm công'} onClose={onClose}
      footer={sel ? <><button className="btn" onClick={() => { setSel(null); setTimeout(() => document.getElementById('tc-q')?.focus(), 20); }}>← Chọn công khác</button>
        <button className="btn pri flex-1" id="tc-ok" disabled={busy} onClick={() => void ok()}>Thêm vào giỏ<K>Enter</K></button></> : <button className="btn" onClick={onClose}>Đóng<K>Esc</K></button>}>
      {!sel ? <div className="flex flex-col gap-1.5 text-[13px]" data-testid="tc">
        <label className="lbl" htmlFor="tc-q">Tìm công (gõ tên · ↑ ↓ Enter)</label>
        <input id="tc-q" className="fld" autoFocus autoComplete="off" role="combobox" aria-expanded="true" aria-controls="tc-ops" aria-activedescendant={'tco' + h} value={q}
          onChange={(x) => { setQ(x.target.value); setHi(0); }}
          onKeyDown={(x) => { if (x.key === 'ArrowDown' || x.key === 'ArrowUp') { x.preventDefault(); setHi((h + (x.key === 'ArrowDown' ? 1 : ops.length - 1)) % ops.length); } else if (x.key === 'Enter') { x.preventDefault(); pick(ops[h]); } }} />
        <div id="tc-ops" role="listbox" aria-label="Dịch vụ" className="border border-line rounded-lg max-h-72 overflow-auto divide-y divide-line">
          {ops.map((o, i) => { const pp = 'p' in o ? o.p : null, ss = pp && svOf(pp);
            return <div key={pp?.id ?? 'ad'} id={'tco' + i} role="option" aria-selected={i === h} data-op={pp?.id ?? 'ad'} onMouseDown={(x) => { x.preventDefault(); pick(o); }}
              className={`px-2.5 py-1.5 min-h-11 cursor-pointer min-w-0 ${i === h ? 'bg-primary/10 outline-2 outline-primary -outline-offset-2' : 'hover:bg-surface-2'}`}>
              <div className="font-semibold [overflow-wrap:anywhere]">{pp ? pp.name : 'Công ngoài danh mục…'}</div>
              <div className="text-[11.5px] opacity-80 [overflow-wrap:anywhere]">{pp ? `${ss!.pm === 'fix' ? fmt(pp.base) + 'đ' : 'gõ giá · gợi ý ' + fmt(pp.base) + 'đ'}${ss!.t ? ' · ' + ss!.t + ' phút' : ''}` : 'gõ tên + giá khách trả (chưa có trong danh mục)'}</div>
            </div>; })}
        </div>
      </div> : <div className="grid gap-2 sm:grid-cols-2 text-[13px]" data-testid="tc-f"
        onKeyDown={(x) => { const t = x.target as HTMLElement; if (x.key === 'Enter' && (t.tagName === 'INPUT' || t.tagName === 'SELECT') && (t as HTMLInputElement).type !== 'checkbox') { x.preventDefault(); void ok(); } }}>
        {'ad' in sel && <label className="min-w-0 sm:col-span-2"><span className="lbl">Tên công (ngoài danh mục) *</span><input id="tc-ad" className="fld" maxLength={200} placeholder="VD: Công đục tường đi ống" value={name} onChange={(x) => { setName(x.target.value); setErr(null); }} />{e('tc-ad')}</label>}
        <label className="min-w-0"><span className="lbl">Giá khách trả{s?.pm === 'go' && p?.floor ? ` (tối thiểu ${fmt(p.floor)}đ)` : ''}</span>
          <NumInput id="tc-pr" money className="fld text-right num" readOnly={s?.pm === 'fix'} value={price} live={setPrice} onCommit={setPrice} />{e('tc-pr')}</label>
        <label className="min-w-0"><span className="lbl">Người làm</span>
          <select id="tc-who" className="fld" value={who} onChange={(x) => { setWho(x.target.value); re(x.target.value, tm); }}>
            <option value="">Để sau (chưa giao thợ)</option>
            <optgroup label="Nhân viên">{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</optgroup>
            {parts.length > 0 && <optgroup label="Đối tác ngoài">{parts.map((x) => <option key={x.id} value={x.id}>{x.name} · {kindOf(x.kind)}</option>)}</optgroup>}
          </select></label>
        <label className="min-w-0"><span className="lbl">Thời gian làm thực tế (phút)</span><NumInput id="tc-tm" className="fld text-right num" placeholder={s?.t ? 'chuẩn ' + s.t : ''} value={tm} live={(t) => { setTm(t); re(who, t); }} onCommit={(t) => { setTm(t); re(who, t); }} /></label>
        {mgr ? <label className="min-w-0"><span className="lbl">{ext ? 'Trả thợ ngoài / lần' : 'Vốn công / lần'}</span>
          <NumInput id="tc-v" money className="fld text-right num" placeholder="trống: chốt sau" value={v} live={(x) => { setV(x); setVEd(true); }} onCommit={(x) => { setV(x); setVEd(true); }} />
          <span className="block text-[11.5px] text-muted mt-0.5" id="tc-vh">{g.v != null ? `Gợi ý ${fmt(g.v)}đ · ${g.h}` : g.h}{vEd && g.v !== v && <button type="button" className="ml-1 underline cursor-pointer" onClick={() => { setV(g.v); setVEd(false); }}>dùng gợi ý</button>}</span></label>
          : <p className="m-0 self-end text-[11.5px] text-muted" data-testid="tc-nv">{'ad' in sel || s?.pm === 'go' ? 'Vốn: Chủ / Người nhà chốt sau (Bổ sung vốn).' : 'Vốn: máy tự tính theo cách của dịch vụ.'}</p>}
        {'ad' in sel && mgr && <label className="sm:col-span-2 flex items-start gap-1.5 cursor-pointer"><input type="checkbox" id="tc-keep" className="mt-0.5" checked={keep} onChange={(x) => setKeep(x.target.checked)} />
          <span>Lưu thành công trong danh mục <span className="block text-[11.5px] text-muted">Định giá sẵn theo giá vừa gõ, vốn theo thời gian. Lần sau tìm tên là có.</span></span></label>}
      </div>}
    </Modal>
  );
}
