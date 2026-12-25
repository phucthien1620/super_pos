/* DV-7B ("đồng ý DV-7C1…C5", wireframe dich-vu-7.html mục B): hộp "Món đang giữ" mở từ nút Sửa / BH (Alt+Z) trên POS — món chưa trả khách
   nhóm theo bước, cần làm lên đầu · Của tôi (mặc định bật với nhân viên ngoài) · ↑↓ Enter mở đúng phiếu ở Dịch vụ · Alt+Z lần nữa = tiếp nhận mới. */
import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { store } from '../data/mock';
import { code, day, DONE, henT, HOLD_G, holdG, holdMine, holdNeed, itName, ST, type Sc, type ScItem } from '../lib/sc';
import { Modal, K } from '../ui/Modal';
import { usePos } from './usePos';
import { useScRem } from './RemModal';

const since = (it: ScItem) => { const d = day(it.stAt); return d <= 0 ? 'hôm nay' : `${d} ngày`; };

export function HoldModal({ onClose, onNew }: { onClose: () => void; onNew: () => void }) {
  const pos = usePos(), mgr = pos.can('bg_sc') /* QNV: nhân viên được báo giá xếp món Chờ báo giá như Chủ */, q = useScRem();
  const [mine, setMine] = useState(pos.role === 'nv'), [at, setAt] = useState(0), box = useRef<HTMLDivElement>(null);
  const rows = (q.data ?? []).flatMap((s) => s.items.map((it) => ({ s, it, g: holdG(it, mgr) })))
    .filter((r): r is { s: Sc; it: ScItem; g: number } => r.g != null && (!mine || holdMine(r.s, r.it, store.user)))
    .sort((a, b) => a.g - b.g || Number(holdNeed(b.it, mgr)) - Number(holdNeed(a.it, mgr)) || (a.s.hen || '9').localeCompare(b.s.hen || '9'));
  const cur = Math.min(at, Math.max(0, rows.length - 1));
  useEffect(() => { box.current?.focus(); }, []);
  const open = (r: { s: Sc; it: ScItem }) => { onClose(); location.hash = `#/dich-vu?sc=${r.s.no}` + (r.it.st === 'cho' && mgr ? `&bg=${r.it.i}` : ''); };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((cur + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % Math.max(1, rows.length)); }
    else if (e.key === 'Enter' && rows[cur]) { e.preventDefault(); open(rows[cur]); }
  };
  useEffect(() => { box.current?.querySelector(`[data-h="${cur}"]`)?.scrollIntoView({ block: 'nearest' }); }, [cur]);
  return <Modal size="md" title={<>Món đang giữ · <span className="num">{rows.length}</span></>} onClose={onClose}
    tools={<label className="flex items-center gap-1 text-[12.5px] whitespace-nowrap cursor-pointer"><input type="checkbox" id="hold-mine" checked={mine} onChange={(e) => { setMine(e.target.checked); setAt(0); }} />Của tôi</label>}>
    <div className="flex flex-col gap-1.5" data-testid="hold">
      <button className="btn pri self-stretch" data-k="z" data-testid="hold-new" onClick={onNew}><Plus />Tiếp nhận mới<K>Alt+Z</K></button>
      {q.isError && <p className="alert bad m-0">Chưa tải được phiếu sửa</p>}
      <div ref={box} tabIndex={0} role="listbox" aria-label="Món đang giữ: ↑↓ chọn, Enter mở phiếu" aria-activedescendant={rows.length ? 'hold-' + cur : undefined}
        onKeyDown={keys} className="flex flex-col gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded" data-testid="hold-list">
        {!rows.length && <p className="text-muted text-center py-6 m-0">{q.isLoading ? 'Đang tải…' : mine ? 'Không có món của bạn · bỏ "Của tôi" để xem cả tiệm' : 'Không giữ món nào của khách'}</p>}
        {rows.map((r, j) => <div key={code(r.s.no, r.it.i)}>
          {(j === 0 || rows[j - 1].g !== r.g) && <div className="text-[12px] font-bold mt-1.5 mb-0.5" role="presentation" data-hg={r.g}>{HOLD_G[r.g]}</div>}
          <div id={'hold-' + j} role="option" aria-selected={j === cur} data-h={j} data-hold={code(r.s.no, r.it.i)} onClick={() => { setAt(j); open(r); }}
            className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 rounded-lg border px-2 py-1.5 cursor-pointer text-[12.5px] ${j === cur ? 'border-primary bg-primary/8' : 'border-line hover:bg-surface-2'}`}>
            <span className="truncate"><b>{code(r.s.no, r.it.i)}</b> · {r.s.name} · {itName(r.it)}</span>
            <span className="num whitespace-nowrap text-muted">hẹn {henT(r.s.hen)}</span>
            <span className="col-span-2 truncate text-[11.5px] text-muted">
              {holdNeed(r.it, mgr) && <span className="tag warn mr-1">cần làm</span>}
              {r.it.st === 'cho' ? `${r.it.de?.by ?? ''} đề nghị ${r.it.de?.lk?.length ?? 0} linh kiện` : ST[r.it.st]} · {since(r.it)}{DONE_T(r.it)} · nhận: {r.s.by}</span>
          </div></div>)}
      </div>
      <p className="text-[11.5px] text-muted m-0 max-sm:hidden">↑↓ chọn · Enter mở đúng phiếu ở Dịch vụ · Esc đóng</p>
    </div>
  </Modal>;
}
const DONE_T = (it: ScItem) => (!DONE.includes(it.st) ? '' : it.goi === null ? ' · chưa gọi khách' : it.goi ? ' · đã gọi khách' : '');
