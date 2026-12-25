/* Lát P · P-6 (DUYỆT WIREFRAME Bán hàng · Lát P, 2026-10-18): thẻ khách — bấm tên khách ở giỏ hoặc Shift+F4.
   SĐT · địa chỉ (địa chỉ giao đã nhớ đầu tiên) · nhóm giá · nợ / hạn mức + Thu nợ đúng khách · 5 hoá đơn gần nhất (B5: một danh sách mới trước,
   hoá đơn còn nợ có nhãn, bấm mở Hoá đơn lọc đúng số) · ghi chú đặc thù. C3 / DT-1: nút "Hồ sơ đầy đủ" mở Đối tác đúng khách
   Lát D: hiện đủ 3 SĐT "số (Nhãn · Tên người)", ✎ Sửa SĐT ngay trên thẻ (mọi vai trò, máy chủ ghi nhật ký); ± Điều chỉnh nợ (Alt+E, Chủ / Người nhà có PIN Chủ)
   + 3 phiếu điều chỉnh gần nhất. Lát E: Sổ nợ · đối chiếu (Alt+A) → sổ nợ khách theo kỳ + chốt đối chiếu. */
import { MoreList } from '../ui/MoreList';
import { CName } from '../ui/CName';
import { useEffect, useState } from 'react';
import { api, MOCK } from '../lib/api';
import { fmt, groupOf } from '../lib/pricing';
import { byId } from '../data/mock';
import { noteScope } from '../lib/variant';
import { Modal, K } from '../ui/Modal';
import { PhonesEd } from '../ui/PhonesEd';
import { phonesOf, who, type Phone } from '../lib/party';
import { dmy } from '../lib/pur';
import { AdjModal } from './AdjModal';
import { AddrEdit, GroupEdit } from './CustEdit';
import { CustLedger } from './CustLedger';
import { usePos } from './usePos';

type Owed = { no: string; at: string; age: number; total: number; debt: number; left: number };
const TYPE = { than: 'Khách thân thiết', nv: 'Nhân viên', walk: 'Khách mua nhanh' } as const;

export function CustCard({ onClose, onCust, onDebt, onHist }: { onClose: () => void; onCust: () => void; onDebt: (cid: string) => void; onHist: (no: string) => void }) {
  const pos = usePos(), b = pos.bill, c = b.cust, g = groupOf(b);
  const [owed, setOwed] = useState<Owed[]>([]), [ed, setEd] = useState<Phone[] | null>(null), [adj, setAdj] = useState(false), [led, setLed] = useState(false), [ae, setAe] = useState(false), [ge, setGe] = useState(false);
  useEffect(() => { if (!MOCK && c.debt > 0) api.get<Owed[]>(`sales/customers/${encodeURIComponent(c.id)}/owed`).then(setOwed, () => setOwed([])); }, [c]);
  const savePh = async () => { try { await pos.custPhones(c.id, ed ?? []); setEd(null); pos.toast('Đã lưu SĐT'); } catch (e) { pos.toast('Chưa lưu được SĐT: ' + String(e)); } };
  const tot = (h: (typeof pos.hist)[number]) => h.t?.total ?? h.lines.reduce((s, l) => s + l.total, 0); /* tổng HĐ (gồm phí giao, giảm…) */
  const bills = [
    ...pos.hist.filter((h) => h.cid === c.id).map((h) => ({ no: h.no, ago: h.day, d: h.day ? `${h.day} ngày trước · ${h.time}` : 'hôm nay ' + h.time, tot: tot(h), n: h.lines.length, rem: owed.find((o) => o.no === h.no)?.left ?? 0 })),
    ...owed.filter((o) => o.no && !pos.hist.some((h) => h.no === o.no)).map((o) => ({ no: o.no, ago: o.age, d: o.at, tot: o.total, n: 0, rem: o.left })),
  ].sort((x, y) => x.ago - y.ago); /* MH-1: 5 dòng + Xem thêm (trước: cắt cứng 5) */
  const noDebt = c.type === 'walk' || (!c.limit && !c.debt);
  return (
    <Modal size="md" title={<><CName name={c.name} nick={c.nick} org={c.kind === 'tc'} /> <span className="font-normal text-muted text-[12px]">{TYPE[c.type]}{c.member ? ' · thành viên' : ''}</span></>} onClose={onClose}
      footer={<><span className="mr-auto self-center text-[11.5px] text-muted">Shift+F4 mở thẻ này</span>
        {c.type !== 'walk' && <a className="btn" data-testid="cc-full" href={'#/doi-tac?kh=' + encodeURIComponent(c.id)} onClick={onClose}>Hồ sơ đầy đủ</a>}
        <button className="btn pri" onClick={() => { onClose(); onCust(); }}>Đổi khách<K>F4</K></button></>}>
      <div data-testid="cc-body" className="text-[12.5px]">
        <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-2 gap-y-1">
          <span className="text-muted">SĐT</span>{ed ? <div><PhonesEd pre="ce" compact value={ed} onChange={setEd} onEnter={() => void savePh()} />
            <div className="flex gap-1 mt-1"><button className="btn sm pri" data-testid="ce-save" onClick={() => void savePh()}>Lưu SĐT</button><button className="btn sm" onClick={() => setEd(null)}>Huỷ</button></div></div>
            : <span><span data-testid="cc-phs">{phonesOf(c).map((p, i) => <span key={i} className="whitespace-nowrap">{i > 0 && ' · '}{p.n} <span className="text-muted">({who(p)})</span></span>)}{!phonesOf(c).length && '—'}</span>
              {c.type !== 'walk' && <button className="btn ghost sm ml-1" data-testid="cc-ph-ed" onClick={() => { setEd(phonesOf(c)); setTimeout(() => document.getElementById('ce-n0')?.focus()); }}>✎ Sửa SĐT</button>}</span>}
          {/* POS-2 C2: ✎ sửa địa chỉ (mọi vai trò) · ✎ đổi nhóm giá (chỉ bill này / lưu hồ sơ; nhân viên lưu hồ sơ cần PIN Chủ) */}
          <span className="text-muted">Địa chỉ</span><span><span data-testid="cc-ad">{c.addrs?.[0]?.addr || '—'}{(c.addrs?.length ?? 0) > 1 && <span className="text-muted"> (+{c.addrs!.length - 1} địa chỉ giao)</span>}</span>
            {c.type !== 'walk' && <button className="btn ghost sm ml-1" data-testid="cc-ad-ed" onClick={() => setAe(true)}>✎ Sửa</button>}</span>
          <span className="text-muted">Nhóm giá</span><span><span data-testid="cc-g"><b>{c.group}</b>{g !== c.group && <span className="text-muted"> (bill này: {g})</span>}</span>
            {c.type !== 'walk' && c.type !== 'nv' && <button className="btn ghost sm ml-1" data-testid="cc-g-ed" onClick={() => setGe(true)}>✎ Đổi</button>}</span>
          <span className="text-muted">Nợ</span><span>{noDebt ? <span className="text-muted">không ghi nợ</span> : <><b className="num">{fmt(c.debt)}đ</b> / hạn mức <span className="num">{fmt(c.limit)}đ</span>
            {c.debt > 0 && <button className="btn sm ml-2" id="cc-debt" onClick={() => { onClose(); onDebt(c.id); }}>Thu nợ</button>}</>}
            {c.type !== 'walk' && pos.canCost && <button className="btn sm ml-1" data-k="a" data-testid="cc-led" title="Alt+A" onClick={() => setLed(true)}>Sổ nợ · đối chiếu</button>}
            {c.type !== 'walk' && pos.canCost && <button className="btn sm ml-1" data-k="e" data-testid="cc-adj" title="Alt+E" onClick={() => setAdj(true)}>± Điều chỉnh nợ</button>}
            {!!c.adjs?.length && <span className="flex flex-col text-[11.5px] text-muted mt-0.5" data-testid="cc-adjs"><MoreList key={'cca' + c.id} id="cca" items={c.adjs} row={(x) => <span key={x.no} className="block">{x.no} · {x.d ? dmy(x.d) : 'đầu kỳ'} · {x.amt > 0 ? '+' : '−'}{fmt(Math.abs(x.amt))} · {x.why}</span>} /></span>}</span>
          {c.member && <><span className="text-muted">Điểm</span><span>{c.points} điểm</span></>}
        </div>
        <b className="block text-[11px] text-muted tracking-wide mt-3 mb-1">HOÁ ĐƠN GẦN NHẤT · {bills.length}</b>
        <div data-testid="cc-bills" className="flex flex-col">
          <MoreList key={'ccb' + c.id} id="ccb" items={bills} row={(x) => <button key={x.no} className="flex items-center gap-2 px-2 py-1.5 border-b border-line text-left cursor-pointer hover:bg-surface-2" title="Mở Hoá đơn (đổi / trả)" onClick={() => { onClose(); onHist(x.no); }}>
            <span className="flex-1">HĐ {x.no} · {x.d}{x.n ? ` · ${x.n} dòng` : ''}</span>{x.rem > 0 && <span className="tag bad">còn nợ {fmt(x.rem)}</span>}<b className="num">{fmt(x.tot)}đ</b></button>} />
          {!bills.length && <span className="text-muted">Chưa có hoá đơn.</span>}
        </div>
        <b className="block text-[11px] text-muted tracking-wide mt-3 mb-1">GHI CHÚ</b>
        {c.notes.length ? c.notes.map((n) => <div key={n.pid + n.text}>⚑ {byId(n.pid)?.name ?? n.pid}{n.vid || n.at ? ` (${noteScope(n)})` : ''}: "{n.text}"{n.level === 'warn' && <span className="tag bad ml-1">Cảnh báo</span>}</div>) : <span className="text-muted">Không có ghi chú.</span>}
      </div>
      {ae && <AddrEdit c={c} onClose={() => setAe(false)} />}
      {ge && <GroupEdit c={c} onClose={() => setGe(false)} />}
      {led && <CustLedger cid={c.id} name={c.name} phone={phonesOf(c)[0]?.n} onClose={() => setLed(false)} />}
      {adj && <AdjModal who={c.name} cur={c.debt} chu={pos.role === 'chu'} onClose={() => setAdj(false)}
        onSave={async (amt, d, why, appr) => { const no = await pos.custAdj(c.id, amt, d, why, appr); pos.toast(`${no}: ${amt > 0 ? 'tăng' : 'giảm'} nợ ${fmt(Math.abs(amt))}đ`); }} />}
    </Modal>
  );
}
