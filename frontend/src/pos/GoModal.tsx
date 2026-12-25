/* LV-C2 hộp "Hàng gõ tay" ("DUYỆT WIREFRAME LV-1" + "đồng ý" 2026-11-19, wireframes/lv-1.html): nút cạnh ô tìm / Alt+X (Alt+A đã là Sổ nợ ở thẻ khách) / ô tìm "tên=giá".
   LV-2 ("DUYỆT WIREFRAME LV-2" bản 3 + "đồng ý" 2026-11-19, wireframes/lv-2.html): lưới 2 cột ngay ngắn (ui/FreeList Fld) · Danh sách chung món ngoài danh mục
   (nút / Alt+L trong hộp, thay chip 8 tên của máy) · ô Vốn / đơn vị (Chủ / Người nhà; trống = % giá bán) · khách quen: "Khách này mua lần trước".
   Không trừ kho, không tạo hàng; bill chỉ in tên gõ. Dòng > 500.000đ: nhân viên cần PIN Chủ / Người nhà (máy chủ kiểm lại). Enter thêm, Esc đóng. */
import { sure } from '../ui/Sure';
import { useEffect, useState } from 'react';
import { products, shop } from '../data/mock';
import { freeHist, freeUseMock, fkey, type FreeHist } from '../lib/free';
import { GO, GO_APPR, GO_NAME, GO_PCT } from '../lib/go';
import { dmyOf } from '../lib/items';
import { fmt } from '../lib/pricing';
import { FreeList, Fld } from '../ui/FreeList';
import { K, Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { PinModal } from './Modals';
import { goFind, usePos } from './usePos';

/* thêm dòng (dùng chung hộp + ô tìm): nhân viên vượt mức → trả 'pin' để bên gọi mở hộp PIN · cost = vốn gõ / đơn vị (Chủ / Người nhà) */
export function goAdd(pos: ReturnType<typeof usePos>, name: string, qty: number, unit: string, price: number, tok?: string, cost?: number | null): 'ok' | 'pin' | 'none' {
  if (!products.some((p) => p.id === GO)) { pos.toast('Chưa có Hàng gõ tay trên máy chủ: tải lại trang'); return 'none'; }
  const ex = goFind(pos.bill, name, unit, price), tot = ((ex?.qty ?? 0) + qty) * price;
  if (tot > GO_APPR && pos.role === 'nv' && !tok) return 'pin';
  const c = pos.role !== 'nv' && cost != null ? cost : null;
  pos.addGo(name, qty, unit, price, tok, c);
  freeUseMock(name, unit, price, c, 'go');
  pos.toast(`Đã thêm ${String(qty).replace('.', ',')} ${unit || 'cái'} ${name.trim() || GO_NAME} × ${fmt(price)}đ · gõ tay, không trừ kho`);
  return 'ok';
}
export const goPinMsg = (name: string, price: number, qty: number) => `Hàng gõ tay "${name.trim() || GO_NAME}" ${fmt(price * qty)}đ (trên ${fmt(GO_APPR)}đ): cần Chủ / Người nhà duyệt`;

export function GoModal({ name0 = '', price0 = null, qty0 = 1, onClose }: { name0?: string; price0?: number | null; qty0?: number; onClose: () => void }) {
  const pos = usePos(), mgr = pos.role !== 'nv', pct = shop.gopct ?? GO_PCT, cust = pos.bill.cust;
  const [name, setName] = useState(name0), [price, setPrice] = useState<number | null>(price0), [qty, setQty] = useState<number | null>(qty0), [unit, setUnit] = useState('cái');
  const [cost, setCost] = useState<number | null>(null), [ls, setLs] = useState(false), [hs, setHs] = useState<FreeHist | null>(null);
  const [err, setErr] = useState<[string, string] | null>(null), [pin, setPin] = useState(false);
  const tot = (price ?? 0) * (qty ?? 0), u = unit.trim() || 'cái';
  /* khách quen: khách này mua cùng tên lần trước (máy chủ, 3 lần) + giá chung gần nhất */
  useEffect(() => {
    const k = fkey(name);
    if (!k) { setHs(null); return; }
    let live = true;
    const t = setTimeout(() => void freeHist(cust.type === 'walk' ? '' : cust.id, name).then((h) => live && setHs(h.rows.length || h.last ? h : null), () => live && setHs(null)), 300);
    return () => { live = false; clearTimeout(t); };
  }, [name, cust.id, cust.type]);
  const ok = async (tok?: string) => {
    if (!price || price <= 0) { setErr(['go-pr', 'Gõ giá một ' + u]); document.getElementById('go-pr')?.focus(); return; }
    if (!qty || qty <= 0) { setErr(['go-q', 'Số lượng phải lớn hơn 0']); document.getElementById('go-q')?.focus(); return; }
    if (mgr && cost != null && cost > price && !await sure('Vốn cao hơn giá bán', { d: `Vốn ${fmt(cost)}đ, giá bán ${fmt(price)}đ: bán dòng này bị lỗ.`, ok: 'Vẫn thêm', no: 'Sửa lại', bad: true })) { document.getElementById('go-c')?.focus(); return; }
    const r = goAdd(pos, name, qty, u, price, tok, cost);
    if (r === 'pin') setPin(true); else if (r === 'ok') onClose();
  };
  const focusQ = () => setTimeout(() => { const q = document.getElementById('go-q') as HTMLInputElement | null; q?.focus(); q?.select(); });
  const e = (f: string) => (err?.[0] === f ? err[1] : null);
  return (
    <Modal ce size="sm" sheet title="Hàng gõ tay" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ<K>Esc</K></button><button className="btn pri flex-1" id="go-ok" onClick={() => void ok()}>Thêm vào giỏ<K>Enter</K></button></>}>
      <div className="grid grid-cols-2 gap-2 text-[13px]" data-testid="go"
        onKeyDown={(x) => { const t = x.target as HTMLElement; if (x.key === 'Enter' && t.tagName === 'INPUT' && !t.closest('[data-testid=free]')) { x.preventDefault(); ok(); } }}>
        <p className="col-span-full m-0 text-[12px] text-muted">Món chưa có trong danh mục: không trừ kho, không tạo hàng. Bill in đúng tên gõ. Gõ nhanh ở ô tìm: <b className="whitespace-nowrap">tên SL*=giá</b>.</p>
        <Fld label={`Tên (không bắt buộc · trống in "${GO_NAME}")`} id="go-nm" full>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5">
            <input id="go-nm" className="fld" autoFocus={!name0} maxLength={200} autoComplete="off" placeholder="VD: Dây rút nhỏ" value={name} onChange={(x) => setName(x.target.value)} />
            <button type="button" id="go-ls" className={`btn ${ls ? 'pri' : ''}`} data-k="l" aria-expanded={ls} title="Danh sách món ngoài danh mục (Alt+L)" onClick={() => setLs((v) => !v)}>Danh sách<K>Alt+L</K></button>
          </div>
        </Fld>
        {ls && <div className="col-span-full min-w-0"><FreeList w="go" mgr={mgr} toast={pos.toast}
          onClose={() => { setLs(false); setTimeout(() => document.getElementById('go-nm')?.focus()); }}
          onPick={(r) => { setName(r.name); setPrice(r.price); setUnit(r.unit); if (mgr) setCost(r.cost ?? null); setErr(null); setLs(false); focusQ(); }} /></div>}
        {hs && <div className="col-span-full flex min-w-0 flex-col gap-1 rounded-md border border-dashed border-line px-1.5 py-1 text-[12px]" data-testid="go-hist" aria-live="polite">
          {hs.rows.length > 0 && <b>{cust.name} mua lần trước:</b>}
          {hs.rows.map((h) => <button key={h.no} type="button" className="btn sm justify-self-start self-start max-w-full" onClick={() => { setPrice(h.price); setErr(null); focusQ(); }}>
            <span className="truncate">{dmyOf(h.at)} · {String(h.q).replace('.', ',')} {h.unit} × {fmt(h.price)}</span></button>)}
          {hs.last && <span className="text-muted">Giá chung gần nhất {fmt(hs.last.price)}/{hs.last.unit}{hs.last.at ? ` (${dmyOf(hs.last.at)})` : ''}</span>}
        </div>}
        <Fld label={`Giá một ${u} *`} id="go-pr" err={e('go-pr')}>
          <NumInput id="go-pr" money autoFocus={!!name0} className="fld text-right num" value={price} live={(v) => { setPrice(v); setErr(null); }} onCommit={setPrice} /></Fld>
        <Fld label="Số lượng" id="go-q" err={e('go-q')}>
          <NumInput id="go-q" className="fld text-right num" value={qty} live={(v) => { setQty(v); setErr(null); }} onCommit={setQty} /></Fld>
        <Fld label="Đơn vị" id="go-u">
          <input id="go-u" className="fld" maxLength={20} autoComplete="off" value={unit} onChange={(x) => setUnit(x.target.value)} /></Fld>
        {mgr && <Fld label={`Vốn một ${u}`} id="go-c">
          <NumInput id="go-c" money className="fld text-right num" placeholder={`trống = ${pct}% giá`} value={cost} live={setCost} onCommit={setCost} /></Fld>}
        <div className="col-span-full flex flex-wrap justify-between gap-x-3 gap-y-0.5 min-w-0 border-t border-line pt-1.5" data-testid="go-sum">
          <span>Thành tiền <b className="num">{fmt(tot)}đ</b></span>
          {mgr && <span className="text-muted" data-testid="go-cost">{cost != null ? <>Vốn <span className="num">{fmt(cost * (qty ?? 0))}đ</span></> : <>Vốn tính {pct}% = <span className="num">{fmt(Math.round(tot * pct / 100))}đ</span></>}</span>}
          {tot > GO_APPR && <span className="basis-full text-[11.5px] text-warning">Trên {fmt(GO_APPR)}đ: {mgr ? 'kiểm lại tên + giá cho đúng' : 'cần Chủ / Người nhà duyệt (PIN)'}</span>}
        </div>
      </div>
      {pin && <PinModal msg={goPinMsg(name, price ?? 0, qty ?? 0)} onOk={(tok) => ok(tok ?? 'mock')} onClose={() => setPin(false)} />}
    </Modal>
  );
}
