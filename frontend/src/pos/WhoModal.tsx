import { HardHat } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api, MOCK } from '../lib/api';
import { drivers } from '../data/mock';
import { fmt } from '../lib/pricing';
import { match } from '../lib/search';
import type { Who } from '../lib/types';
import { K, Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { usePos } from './usePos';

/* HH-5b người làm (máy chủ sales/work.py partners): nhân viên + đối tác ngoài (thợ th · xe · nhà xe nx); tho = khách nhóm Thợ chưa gắn đối tác */
export interface Partner { id: string; name: string; phone: string; kind: string; cid: string; debt: number }
export interface Ppl { wg?: number /* DV-12C2 mức chung (Chủ / Người nhà) */; users: { id: string; name: string; wg?: number }[]; partners: Partner[]; tho: { cid: string; name: string; phone: string; debt: number }[] }
const KIND: Record<string, string> = { th: 'Thợ', xe: 'Xe', nx: 'Nhà xe' };
export const kindOf = (k: string) => KIND[k] ?? k;
/* bản giả: nhân viên lấy từ danh sách người giao mẫu */
const MOCK_PPL: Ppl = { users: drivers.filter((d) => d.kind === 'Nhân viên').map((d) => ({ id: 'u:' + d.id, name: d.name })), partners: [], tho: [] };
export const usePpl = () => useQuery({ queryKey: ['partners'], queryFn: () => (MOCK ? Promise.resolve(MOCK_PPL) : api.get<Ppl>('sales/partners')) });

/* DUYỆT WIREFRAME HH-5b mục 2: tab Nhân viên (phím 1…9, không phát sinh chi) · Đối tác ngoài (gõ tên / SĐT, khách nhóm Thợ kèm nợ, thêm thợ mới).
   Chủ / Người nhà sửa tiền trả / đơn vị. Enter = Giao · Để sau = bỏ người làm (HĐ vẫn lập, vào Việc cần làm "Chưa giao thợ"). */
export function WhoModal({ title, unit, cur, pay0, tm0, onPick, onClose }: { title: string; unit: string; cur?: Who; pay0: number; tm0?: number | null; onPick: (w: Who | null) => void; onClose: () => void }) {
  const pos = usePos(), mgr = pos.role !== 'nv', qc = useQueryClient(), d = usePpl().data;
  const [tab, setTab] = useState<'u' | 'x'>(cur?.w.startsWith('x:') ? 'x' : 'u'), [sel, setSel] = useState(cur?.w ?? ''), [q, setQ] = useState('');
  const [pay, setPay] = useState<number | null>(cur?.pay ?? pay0), [err, setErr] = useState(''), box = useRef<HTMLDivElement>(null);
  const [tm, setTm] = useState<number | null>(cur?.tm ?? tm0 ?? null); /* DV-12 phút làm (tm0 !== undefined: hiện ô) */
  /* con trỏ vào hộp (mở từ Việc cần làm / giỏ): phím 1…9 · Enter tới được hộp này */
  useEffect(() => { box.current?.querySelector<HTMLElement>(tab === 'u' ? '[data-nv]' : '#who-q')?.focus(); }, [tab, !!d]);
  const hit = (s: string, ph: string) => !q.trim() || match(q, s) || (/\d{3}/.test(q) && ph.replace(/\D/g, '').includes(q.replace(/\D/g, '')));
  const ps = (d?.partners ?? []).filter((x) => hit(x.name, x.phone)), th = (d?.tho ?? []).filter((x) => hit(x.name, x.phone));
  const name = (id: string) => [...(d?.users ?? []), ...(d?.partners ?? [])].find((x) => x.id === id)?.name ?? cur?.n ?? '';
  const add = async (body: { name?: string; cid?: string }) => {
    try { const r = await api.post<Ppl & { id: string }>('sales/partners', body); qc.setQueryData(['partners'], r); setSel(r.id); setQ(''); setErr(''); pos.toast('Đã thêm thợ ngoài ' + (r.partners.find((x) => x.id === r.id)?.name ?? '')); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  const ok = (id = sel) => {
    if (!id || (tab === 'u') !== id.startsWith('u:')) { setErr(tab === 'u' ? 'Chọn nhân viên' : 'Chọn đối tác ngoài'); return; }
    onPick({ w: id, n: name(id), ...(id.startsWith('x:') && mgr && pay != null ? { pay } : {}), ...(tm0 !== undefined ? { tm } : {}) });
  };
  const keys = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement, typing = t.tagName === 'INPUT';
    if (e.altKey && /^[nt]$/i.test(e.key)) { e.preventDefault(); e.stopPropagation(); setTab(e.key.toLowerCase() === 'n' ? 'u' : 'x'); return; }
    if (tab === 'u' && !typing && /^[1-9]$/.test(e.key)) { const u = d?.users[+e.key - 1]; if (u) { e.preventDefault(); setSel(u.id); box.current?.querySelector<HTMLElement>(`[data-nv="${u.id}"]`)?.focus(); } return; }
    if (e.key === 'Enter' && !(t.tagName === 'BUTTON' && t.dataset.pk == null && t.dataset.nv == null)) { /* Enter ở ô người = chọn người đó + giao */
      e.preventDefault();
      if (t.id === 'who-q' && !sel.startsWith('x:') && ps[0]) setSel(ps[0].id); else ok(t.dataset.nv ?? t.dataset.pk ?? sel);
    }
  };
  return (
    <Modal ce size="sm" title={<span className="inline-flex items-center gap-2 min-w-0"><HardHat className="size-4 flex-none" /><span className="truncate">Người làm · {title}</span></span>} onClose={onClose}
      footer={<><button className="btn" data-testid="who-later" onClick={() => onPick(null)}>Để sau</button><button className="btn pri flex-1" id="who-ok" onClick={() => ok()}>GIAO<K>Enter</K></button></>}>
      <div ref={box} data-testid="who" onKeyDown={keys}>
        <div className="flex gap-1.5 mb-2" role="tablist">
          <button role="tab" aria-selected={tab === 'u'} data-k="n" className={`btn sm flex-1 ${tab === 'u' ? 'pri' : ''}`} onClick={() => setTab('u')}>Nhân viên<K>Alt+N</K></button>
          <button role="tab" aria-selected={tab === 'x'} data-k="t" className={`btn sm flex-1 ${tab === 'x' ? 'pri' : ''}`} onClick={() => setTab('x')}>Đối tác ngoài<K>Alt+T</K></button>
        </div>
        {tab === 'u' ? <>
          <div className="flex flex-wrap gap-1.5">{(d?.users ?? []).map((u, i) => <button key={u.id} data-nv={u.id}
            className={`btn sm ${sel === u.id ? 'pri' : ''}`} onClick={() => setSel(u.id)}>{i < 9 && <kbd>{i + 1}</kbd>}{u.name}</button>)}</div>
          <p className="text-[11.5px] text-muted mt-2 mb-0">Không phát sinh chi. Ghi vào Công theo người (tính lương sau).</p>
        </> : <>
          <label className="lbl" htmlFor="who-q">Gõ tên / SĐT thợ, xe</label>
          <input id="who-q" className="fld" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-col gap-1 mt-1.5 max-h-56 overflow-auto">
            {ps.map((x) => <button key={x.id} data-pk={x.id} className={`btn sm !justify-between !h-auto min-h-8 text-left ${sel === x.id ? 'pri' : ''}`} onClick={() => setSel(x.id)}>
              <span className="min-w-0 truncate">{x.name}</span><span className="flex-none text-[11.5px] whitespace-nowrap">{kindOf(x.kind)}{x.phone && ' · ' + x.phone}{x.debt > 0 && ` · nợ ${fmt(x.debt)}`}</span></button>)}
            {th.map((x) => <button key={x.cid} data-tho={x.cid} className="btn sm !justify-between !h-auto min-h-8 text-left" title="Khách nhóm Thợ: chọn = thêm làm đối tác (trả công trừ nợ được)" onClick={() => void add({ cid: x.cid })}>
              <span className="min-w-0 truncate">{x.name}</span><span className="flex-none text-[11.5px] whitespace-nowrap">khách nhóm Thợ{x.debt > 0 && ` · nợ ${fmt(x.debt)}`}</span></button>)}
            {!ps.length && !th.length && q.trim() && !MOCK && <button className="btn sm add self-start" id="tho-new" onClick={() => void add({ name: q.trim() })}>＋ Thêm thợ “{q.trim()}”</button>}
          </div>
          {mgr ? <div className="mt-2"><label className="lbl" htmlFor="who-pay">Trả người làm / {unit}</label>
            <NumInput id="who-pay" money className="fld text-right num" value={pay} onCommit={setPay} live={setPay} /></div>
            : <p className="text-[11.5px] text-muted mt-2 mb-0">Tiền trả thợ theo mặc định (Chủ / Người nhà sửa).</p>}
          <p className="text-[11.5px] text-muted mt-1 mb-0">Đối tác ngoài: máy ghi <b>phải trả</b>. Đối tác gắn khách nhóm Thợ đang nợ: trả bằng trừ nợ được.</p>
        </>}
        {tm0 !== undefined && <div className="mt-2"><label className="lbl" htmlFor="who-tm">Thời gian làm (phút) · vốn công theo thời gian</label>
          <NumInput id="who-tm" className="fld text-right num" placeholder="không bắt buộc" value={tm} onCommit={setTm} live={setTm} /></div>}
        {err && <p className="text-[12.5px] text-danger mt-1.5 mb-0" role="alert">{err}</p>}
      </div>
    </Modal>
  );
}
