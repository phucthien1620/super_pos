/* KH khách hỏi · chưa có (DUYỆT WIREFRAME Khách hỏi + tiêu đề cố định, "đồng ý KH-1…KH-6"; wireframe khach-hoi.html).
   AskHost (gắn ở App): nhận openAsk() từ ô "—" ma trận, dòng cuối danh sách loại, tìm không ra. quick = món đã có lần hỏi → +1 ngay.
   Hộp: nút "Ghi +1 lần hỏi" chọn sẵn (Enter); "Thêm chi tiết ▾" gập sẵn (khách, SĐT, SL, ghi chú); bill có khách → gợi ý "Gắn …?".
   Sau khi ghi: thông báo có Thêm chi tiết · Hoàn tác (người ghi, 10 phút). Loại chưa có từ danh sách: chọn / gõ giá trị từng thuộc tính. */
import { parseQty, qtyTxt } from '../ui/NumInput';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/Auth';
import { byId } from '../data/mock';
import { askApi, type AskIn, type AskOpen } from '../lib/ask';
import { attrs, natural, vn } from '../lib/variant';
import { Modal } from '../ui/Modal';
import { usePos } from './usePos';

type Ed = { ev: number; who: string; phone: string; qty: string; note: string };
export function AskHost() {
  const pos = usePos(), qc = useQueryClient(), me = useSession().me, [o, setO] = useState<(AskOpen & { ed?: Ed }) | null>(null);
  const by = me?.name ?? (pos.role === 'chu' ? 'Chủ' : pos.role === 'nha' ? 'Người nhà' : 'Nhân viên');
  const re = () => void qc.invalidateQueries({ queryKey: ['asks'] });
  const done = (x: AskOpen, r: { ev: number; row: { all: number; phones: number } }, ed?: Partial<Ed>) => {
    re();
    pos.toast(`${x.name}: hỏi lần ${r.row.all}${ed?.phone ? ' · có SĐT ' + ed.phone : ''}`,
      { label: 'Thêm chi tiết', fn: () => setO({ ...x, ed: { ev: r.ev, who: ed?.who ?? '', phone: ed?.phone ?? '', qty: ed?.qty ?? '', note: ed?.note ?? '' } }) },
      { label: 'Hoàn tác', fn: () => void askApi.undo(r.ev).then(() => { re(); pos.toast('Đã hoàn tác lần hỏi vừa ghi'); }, (e) => pos.toast(String(e instanceof Error ? e.message : e))) });
  };
  const add = async (x: AskOpen, d: Partial<AskIn> = {}) => {
    try { done(x, await askApi.add({ kind: x.kind, pid: x.pid, vk: x.vk, name: x.name, ...d }, by), d as Partial<Ed>); return true; }
    catch (e) { pos.toast('Chưa ghi được: ' + (e instanceof Error ? e.message : String(e))); return false; }
  };
  useEffect(() => {
    const f = (e: Event) => { const x = (e as CustomEvent<AskOpen>).detail; if (x.quick && x.vk) void add(x); else setO(x); };
    addEventListener('spos-ask', f); return () => removeEventListener('spos-ask', f);
  }, [by]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!o) return null;
  return <AskModal o={o} cust={pos.bill.cust.type !== 'walk' ? { name: pos.bill.cust.name, phone: pos.bill.cust.phone } : null} onClose={() => setO(null)}
    onOk={async (x, d) => {
      if (o.ed) { try { const r = await askApi.edit(o.ed.ev, d); re(); setO(null); pos.toast(`Đã lưu chi tiết · ${x.name}: ${r.row.phones} khách để lại SĐT`); } catch (e) { pos.toast(String(e instanceof Error ? e.message : e)); } return; }
      if (await add(x, d)) setO(null);
    }} />;
}

function AskModal({ o, cust, onClose, onOk }: { o: AskOpen & { ed?: Ed }; cust: { name: string; phone: string } | null; onClose: () => void; onOk: (x: AskOpen, d: Partial<AskIn>) => void }) {
  const p = o.pid ? byId(o.pid) : null, A = p ? attrs(p) : [], pick = o.kind === 'v' && !o.vk; /* dòng cuối danh sách: chọn / gõ giá trị từng thuộc tính */
  const [vals, setVals] = useState<string[]>(() => A.map(() => '')), [name, setName] = useState(o.name);
  const [who, setWho] = useState(o.ed?.who ?? ''), [phone, setPhone] = useState(o.ed?.phone ?? ''), [qty, setQty] = useState(o.ed?.qty ?? ''), [note, setNote] = useState(o.ed?.note ?? ''), [err, setErr] = useState('');
  const okRef = useRef<HTMLButtonElement>(null), more = useRef<HTMLDetailsElement>(null);
  useEffect(() => { setTimeout(() => (pick ? document.getElementById('ak-a0') : o.kind === 't' && !o.name ? document.getElementById('ak-name') : okRef.current)?.focus(), 30); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = () => {
    let x: AskOpen = { ...o, name: o.kind === 't' ? name.trim() : o.name };
    if (pick) {
      const vs = vals.map((v) => v.trim().replace(/^ø/i, '').replace(',', '.'));
      if (vs.some((v) => !v)) { setErr('Chọn / gõ đủ giá trị từng thuộc tính'); return; }
      const vk = vs.join('-');
      if (p!.variants?.stock[vk] !== undefined) { setErr('Loại này đã có: chọn trong bảng'); return; }
      x = { ...x, vk, name: p!.name + ' ' + vn(p!, vk) };
    }
    if (!x.name) { setErr('Gõ tên hàng khách hỏi'); return; }
    onOk(x, { who: who.trim(), phone: phone.trim(), qty: qty.trim() ? parseQty(qty) || null : null, note: note.trim() });
  };
  return <Modal ce size="sm" title={o.ed ? 'Khách hỏi · thêm chi tiết' : pick ? 'Khách hỏi loại chưa có' : o.kind === 'n' ? `Ghi khách hỏi · ${o.name}` : 'Khách hỏi · chưa có'} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Huỷ</button><button ref={okRef} className="btn pri xl flex-1" id="ak-ok" onClick={go}>{o.ed ? 'LƯU CHI TIẾT' : 'GHI +1 LẦN HỎI · Enter'}</button></>}>
    <div className="flex flex-col gap-2" data-testid="ak-f" onKeyDown={(e) => { if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement) && (e.target as HTMLElement).tagName !== 'SUMMARY') { e.preventDefault(); go(); } }}>
      {pick ? <><b>{p!.name}</b>{A.map((a, i) => <label key={a.key ?? a.label}><span className="lbl">{a.label}</span>
        <input id={'ak-a' + i} className="fld" list={'ak-l' + i} autoComplete="off" placeholder="chọn hoặc gõ giá trị mới" value={vals[i]} onChange={(e) => setVals(vals.map((v, j) => (j === i ? e.target.value : v)))} />
        <datalist id={'ak-l' + i}>{natural(a.values).map((v) => <option key={v} value={v} />)}</datalist></label>)}</>
        : o.kind === 't' ? <label><span className="lbl">Hàng khách hỏi</span><input id="ak-name" className="fld" maxLength={160} value={name} onChange={(e) => setName(e.target.value)} /></label>
        : <b data-testid="ak-name">{o.name}</b>}
      <details ref={more} open={!!o.ed} data-testid="ak-more"><summary className="cursor-pointer text-[13px] py-1">Thêm chi tiết ▾ <span className="text-[11.5px] text-muted">(khách muốn được gọi lại)</span></summary>
        <div className="flex flex-col gap-1.5">
          {cust && !who && <button type="button" className="btn sm self-start" id="ak-cust" onClick={() => { setWho(cust.name); setPhone(cust.phone); }}>Gắn {cust.name}?</button>}
          <label><span className="lbl">Khách</span><input id="ak-who" className="fld" maxLength={80} value={who} onChange={(e) => setWho(e.target.value)} /></label>
          <label><span className="lbl">SĐT</span><input id="ak-phone" className="fld" inputMode="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <label><span className="lbl">SL cần</span><input id="ak-qty" className="fld" inputMode="decimal" value={qty} onChange={(e) => setQty(qtyTxt(e, qty))} /></label>
          <label><span className="lbl">Ghi chú</span><input id="ak-note" className="fld" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        </div></details>
      {err && <div className="alert bad" role="alert"><span>{err}</span></div>}
    </div></Modal>;
}
