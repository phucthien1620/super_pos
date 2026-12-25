import { sure } from '../ui/Sure';
import { ChevronLeft, ChevronRight, Pencil, Undo2, X } from 'lucide-react';
import { byId } from '../data/mock';
import { fmt, totals } from '../lib/pricing';
import { choNoi } from '../lib/ret';
import { vn } from '../lib/variant';
import { qtyTxt } from '../lib/small';
import { usePos } from './usePos';

/* P22 (DUYỆT WIREFRAME POS bán hàng): ngăn kéo "↩ Hàng khách trả" sát trái giỏ ở bill đổi hàng; đẩy ra / vào (◀ ▶, bấm dải hẹp, Alt+R), nhớ theo bill;
   ✎ Sửa hàng trả mở lại hộp trả; ✕ Bỏ đổi xoá bill đổi (HĐ cũ không đổi). Màn < 1024: dải gập ở đầu giỏ (RetStrip) */
export function RetBody({ onEdit, fold }: { onEdit: () => void; fold?: boolean }) {
  const pos = usePos(), r = pos.bill.ret!, o = pos.bill.pgo;
  const drop = () => { const i = pos.cur; void sure('Bỏ đổi hàng?', { d: `Xoá B${pos.bill.no}${pos.bill.lines.length ? ` cùng ${pos.bill.lines.length} dòng hàng mới` : ''}. HĐ ${r.hd} giữ nguyên.`, ok: 'Bỏ đổi hàng', no: 'Đổi tiếp', bad: true }).then((y) => { if (y) { pos.delBill(i); pos.toast('Đã bỏ đổi hàng'); } }); };
  return (
    <div className="flex flex-col gap-1.5 text-[12.5px]" data-testid="ret-body">
      <div className="flex items-center gap-1"><b className="flex-1"><Undo2 className="inline size-4 mr-1" />HÀNG KHÁCH TRẢ</b>
        {fold && <button className="btn sm" data-testid="rd-fold" aria-expanded title="Thu ngăn kéo (Alt+R)" onClick={pos.retFold}><ChevronLeft />Thu</button>}</div>
      <span className="text-[11.5px] text-muted">HĐ {r.hd} · {r.reason} · {r.back === 'kho' ? 'về kho bán' : 'hàng lỗi'}</span>
      {r.rows.map((x, i) => { const p = byId(x.pid); return (
        <button key={i} className="flex items-center gap-2 text-left p-2 rounded-md border border-line bg-surface cursor-pointer hover:bg-surface-2" title="Bấm để sửa hàng trả" onClick={onEdit}>
          <span className="flex-1 min-w-0">{p.name}{x.vid ? ' ' + vn(p, x.vid) : ''}<br /><span className="text-[11px] text-muted">trả {qtyTxt(x.unit, x.qty)}</span></span><b className="num">−{fmt(x.refund)}</b></button>
      ); })}
      {!!r.giam && <div className="flex justify-between gap-2 text-muted" data-testid="rd-giam"><span>HĐ cũ có giảm giá, không hoàn</span><span className="num">+{fmt(r.giam)}</span></div>}
      <div className="flex justify-between"><span>Tổng trả</span><b className="num">−{fmt(r.total)}</b></div>
      {o && o.left > 0 && <div className="border-t border-line pt-1.5 grid gap-0.5" data-testid="rd-cu">
        <div className="flex justify-between gap-2"><span>HĐ cũ chưa thu ({o.no})</span><b className="num">{fmt(o.left)}</b></div>
        <div className="flex justify-between gap-2"><span>Còn thu {choNoi(o)}</span><b className="num">{fmt(Math.max(0, o.left + totals(pos.bill).grand))}đ</b></div></div>}
      <div className="flex gap-1"><button className="btn sm" data-testid="rd-edit" onClick={onEdit}><Pencil />Sửa hàng trả</button><button className="btn ghost sm" onClick={drop}><X />Bỏ đổi</button></div>
    </div>
  );
}
export function RetDrawer({ onEdit }: { onEdit: () => void }) {
  const pos = usePos(), r = pos.bill.ret!;
  return (
    <aside className="max-lg:hidden min-h-0 overflow-auto border-l-2 border-fg bg-surface-2" aria-label="Hàng khách trả" data-testid="ret-drawer">
      {r.min
        ? <button className="w-full h-full flex flex-col items-center justify-between py-3 cursor-pointer hover:bg-line" data-testid="rd-open" aria-expanded={false} title="Mở ngăn kéo hàng trả (Alt+R)" onClick={pos.retFold}>
            <span className="[writing-mode:vertical-rl] rotate-180 font-bold text-[12.5px]">↩ Trả {r.rows.length} dòng −{fmt(r.total)}</span><ChevronRight className="size-4" /></button>
        : <div className="p-2"><RetBody onEdit={onEdit} fold /></div>}
    </aside>
  );
}
