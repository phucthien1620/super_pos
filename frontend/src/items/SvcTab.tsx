/* DV-12C1 Hàng hoá › tab "Dịch vụ" (wireframe dv-11-12.html): dịch vụ tách khỏi hàng thường — không tồn / mã vạch / đơn vị mua.
   Tìm ( / ), ↑ ↓ chọn, Enter mở sửa (Chủ / Người nhà). Nhân viên: xem + tạo mới (chờ duyệt), không thấy cách tính vốn. */
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Empty } from '../ui/Empty';
import { products } from '../data/mock';
import { fmt } from '../lib/pricing';
import { match } from '../lib/search';
import { catOf } from '../lib/items';
import { svOf, VM } from './SvcBox';

export const SYS = ['dv-khac', 'dv-phikt', 'dv-phibh']; /* dịch vụ gõ giá của hệ thống: công ngoài danh mục, phí kiểm tra / BH */
export function SvcTab({ mgr, onOpen, onNew }: { mgr: boolean; onOpen: (id: string) => void; onNew?: () => void }) {
  const [q, setQ] = useState(''), [hi, setHi] = useState(0);
  const ls = products.filter((p) => p.svc && !SYS.includes(p.id) && p.st !== 'luu' && (!q.trim() || match(q, p.name + ' ' + p.code)))
    .sort((a, b) => (a.st === 'cho' ? 0 : 1) - (b.st === 'cho' ? 0 : 1) || a.name.localeCompare(b.name, 'vi'));
  const go = (i: number) => { const n = Math.max(0, Math.min(ls.length - 1, i)); setHi(n); document.querySelector<HTMLElement>(`[data-dv="${ls[n]?.id}"]`)?.focus(); };
  return (
    <div className="flex flex-col gap-2 min-w-0" data-testid="dv-tab">
      <input id="dv-q" className="fld max-w-[460px]" aria-label="Tìm dịch vụ" placeholder="Tìm dịch vụ: tên, mã ( / )" autoComplete="off" value={q}
        onChange={(e) => { setQ(e.target.value); setHi(0); }} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); go(0); } if (e.key === 'Enter' && ls[0] && mgr) { e.preventDefault(); onOpen(ls[0].id); } }} />
      <ul className="m-0 p-0 list-none border border-line rounded-lg divide-y divide-line min-w-0" role="list">
        {ls.map((p, i) => {
          const s = svOf(p), bad = (s.pm === 'fix' && !p.base) || (s.vm === 'cd' && p.costFix == null);
          return <li key={p.id} className="min-w-0">
            <button className={`w-full text-left px-2.5 py-2 min-h-11 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0 cursor-pointer hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] ${i === hi ? 'bg-surface-2' : ''}`}
              data-dv={p.id} tabIndex={i === hi ? 0 : -1} aria-disabled={!mgr} onClick={() => mgr && onOpen(p.id)}
              onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); go(i + (e.key === 'ArrowDown' ? 1 : -1)); } }}>
              <b className="min-w-0 [overflow-wrap:anywhere]">{p.name}</b>
              <span className="text-[12px] text-muted min-w-0 [overflow-wrap:anywhere]">{catOf(p.cat)?.c.name ?? ''}</span>
              {p.st === 'cho' && <span className="tag warn" data-testid="dv-cho">chờ duyệt</span>}
              {mgr && bad && <span className="tag warn" data-testid="svc-norule">Chưa có quy định</span>}
              <span className="basis-full text-[12px] min-w-0 [overflow-wrap:anywhere]" data-testid="dv-sub">
                {s.pm === 'fix' ? `định giá ${fmt(p.base)}đ` : `gõ giá · gợi ý ${fmt(p.base)}đ, tối thiểu ${fmt(p.floor)}đ`}{s.t ? ` · chuẩn ${s.t} phút` : ''}
                {mgr && s.vm ? ` · ${VM[s.vm]}${s.vm !== 'tg' && p.costFix != null ? ' ' + fmt(p.costFix) + 'đ' : ''}` : ''} · {p.saleUnit}</span>
            </button></li>;
        })}
        {!ls.length && <li>{q.trim() ? <Empty title="Không có dịch vụ khớp" act={<button className="btn sm" onClick={() => setQ('')}>Xoá ô tìm</button>} />
          : <Empty title="Chưa có dịch vụ" act={onNew && <button className="btn sm pri" onClick={onNew}><Plus aria-hidden />Dịch vụ mới</button>}>Tiền công lắp đặt, sửa chữa… bán ở POS: Thêm công · F7. Dịch vụ không có tồn kho, mã vạch.</Empty>}</li>}{/* HHO-1 A4 */}
      </ul>
      <p className="m-0 text-[11.5px] text-muted">Dịch vụ không có tồn kho, mã vạch, đơn vị mua. Bán ở POS: Thêm công · F7. {mgr ? 'Enter / bấm để sửa.' : 'Dịch vụ bạn tạo chờ Chủ / Người nhà duyệt.'}</p>
    </div>
  );
}
