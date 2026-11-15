/* DT-1 Đối tác › hồ sơ khách (DUYỆT WIREFRAME DT-1 doi-tac.html, "đồng ý DT-C1"): đầu hồ sơ nợ / hạn mức + thanh, NCC liên kết (nợ ròng), thợ ngoài,
   Thu nợ · Điều chỉnh nợ · Cấn trừ với NCC · Bán cho khách này; 4 tab Hồ sơ · Công nợ (sổ theo kỳ Lát E) · Hoá đơn (+ HĐ khách lẻ cùng SĐT, chỉ xem) · Phiếu khác.
   Nhân viên: sửa SĐT / địa chỉ / ghi chú; nhóm giá, hạn mức, thành viên, liên kết NCC, lưu trữ chỉ Chủ / Người nhà; không thấy doanh số, nợ NCC, công thợ. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { byId, customers } from '../data/mock';
import { api, ApiErr } from '../lib/api';
import { GRA } from '../lib/items';
import { netText, offMax, phoneDup, phonesOf, withPhones, type Card, type Phone } from '../lib/party';
import { fmt } from '../lib/pricing';
import { dmy } from '../lib/pur';
import { custApply } from '../lib/sync';
import { dead, qTxt } from '../lib/pick';
import type { Customer } from '../lib/types';
import { AdjModal } from '../pos/AdjModal';
import { CustLedger } from '../pos/CustLedger';
import { DebtModal } from '../pos/DebtModal';
import { InvModal } from '../pos/HistModal';
import { PinModal } from '../pos/Modals';
import { usePos } from '../pos/usePos';
import { Modal } from '../ui/Modal';
import { NumInput } from '../ui/NumInput';
import { PhonesEd } from '../ui/PhonesEd';
import { PrintModal, type PrintDoc } from '../ui/Print';

const msg = (e: unknown) => (e instanceof ApiErr ? e.message : String(e));
const N = ({ v }: { v: number }) => <span className="num whitespace-nowrap">{fmt(v)}</span>;
export type Sub = 'ho' | 'no' | 'hd' | 'pk' | 'role' | 'nl';
const SUBS: [Sub, string][] = [['ho', 'Hồ sơ'], ['no', 'Công nợ'], ['hd', 'Hoá đơn'], ['pk', 'Phiếu khác'], ['role', 'Mua hộ / Giới thiệu'], ['nl', 'Người lấy hàng']];
/* phiếu khác → màn mở được (DT-3: + phiếu giao) */
const docHref = (no: string) => (/^(BG|DH)/.test(no) ? '#/bao-gia?sel=' + no : /^SC/.test(no) ? '#/dich-vu?sc=' + no : /^PG/.test(no) ? '#/giao-nhan?pg=' + no : '');
const docPage = (no: string) => (/^(BG|DH)/.test(no) ? 'Báo giá' : /^SC/.test(no) ? 'Dịch vụ' : 'Giao nhận');
const XKN: Record<string, string> = { xe: 'xe ngoài', nx: 'nhà xe', th: 'thợ ngoài' };
/* DT-3: ↑↓ chuyển dòng trong danh sách (nút) */
const arrows = (e: React.KeyboardEvent<HTMLElement>) => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const bs = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-row]')], i = bs.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return;
  e.preventDefault(); bs[Math.max(0, Math.min(bs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
};
const Chip = ({ on, onClick, children, ...p }: { on: boolean; onClick: () => void; children: React.ReactNode } & Record<`data-${string}`, string>) =>
  <button {...p} className={`btn sm flex-none whitespace-nowrap ${on ? 'pri' : ''}`} aria-pressed={on} onClick={onClick}>{children}</button>;

export function CustDetail({ c, sub0, onBack, onSaved, onSup }: { c: Customer; sub0?: Sub; onBack: () => void; onSaved: () => void; onSup: (sid: string) => void }) {
  const pos = usePos(), mgr = pos.role !== 'nv', qc = useQueryClient();
  const [sub, setSub] = useState<Sub>(sub0 ?? 'ho'), [dlg, setDlg] = useState<'debt' | 'adj' | 'ct' | 'gop' | null>(null);
  const card = useQuery({ queryKey: ['card', c.id], queryFn: () => api.get<Card>(`sales/customers/${encodeURIComponent(c.id)}/card`) });
  const k = card.data, sup = k?.sup, over = c.limit > 0 && c.debt > c.limit;
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); }, [c.id]);
  const done = () => { void qc.invalidateQueries({ queryKey: ['card', c.id] }); onSaved(); };
  return (
    <section className="min-w-0 flex flex-col gap-2" aria-label={'Hồ sơ ' + c.name} data-testid="dt-det">
      <div className="flex flex-col gap-1.5 border-b-2 border-fg pb-2">
        <button className="btn ghost sm self-start lg:hidden" data-testid="dt-back" onClick={onBack}><ArrowLeft />Danh sách</button>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-start">
          <h2 ref={h} tabIndex={-1} className="m-0 text-[18px] truncate outline-none" title={c.name}>{c.name}</h2>
          <span className="tag whitespace-nowrap">{c.group}{c.member ? ' · thành viên' : ''}{c.arch ? ' · lưu trữ' : ''}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
          <span className="whitespace-nowrap">Nợ <b className="num" data-testid="dt-debt">{fmt(c.debt)}</b>{c.limit > 0 && <> / hạn mức <N v={c.limit} /></>}</span>
          {c.limit > 0 && <span className="h-1.5 w-40 max-w-full rounded-full bg-surface-2 border border-line overflow-hidden" aria-hidden><i className={`block h-full ${over ? 'bg-danger' : 'bg-fg'}`} style={{ width: Math.min(100, Math.round(c.debt / c.limit * 100)) + '%' }} /></span>}
          {over && <span className="tag bad" data-testid="dt-over">Vượt hạn mức</span>}
          {k?.buy != null && <span className="text-muted whitespace-nowrap" data-testid="dt-buy">mua 12 tháng <N v={k.buy} /></span>}
        </div>
        {sup && <div className="text-[12px] text-muted" data-testid="dt-sup">Cũng là NCC: <button className="btn ghost sm !px-1 font-bold" onClick={() => onSup(sup.id)}>{sup.name}</button> · tiệm nợ NCC <N v={sup.debt} /> · ròng: <b className="text-fg whitespace-nowrap" data-testid="dt-net">{netText(c.debt, sup.debt)}</b></div>}
        {!!k?.drv?.length && <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted" data-testid="dt-tho">{k.drv.map((x) => <span key={x.id} data-lk={x.id}>
          <span className="tag">Cũng là {XKN[x.kind]}</span> {x.name}{x.cong != null && x.cong > 0 && <> · công chưa trả <N v={x.cong} /> (trả bằng trừ nợ ở Dịch vụ › Công thợ / xe)</>}</span>)}</div>}
        <div className="flex flex-wrap gap-1.5">
          {c.debt > 0 && <button className="btn sm" data-testid="dt-thu" onClick={() => setDlg('debt')}>Thu nợ</button>}
          {mgr && <button className="btn sm" data-testid="dt-adj" onClick={() => setDlg('adj')}>± Điều chỉnh nợ</button>}
          {mgr && sup && c.debt > 0 && sup.debt > 0 && <button className="btn sm" data-testid="dt-ct" onClick={() => setDlg('ct')}>Cấn trừ với NCC</button>}
          {!c.arch && <button className="btn sm pri" data-testid="dt-sell" onClick={() => pos.sellTo(customers.find((x) => x.id === c.id) ?? c)}>Bán cho khách này</button>}
          {pos.role === 'chu' && !c.arch && <button className="btn sm" id="dt-gop" data-testid="dt-gop" onClick={() => setDlg('gop')}>Gộp với hồ sơ khác…</button>}
        </div>
        <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Hồ sơ khách">
          {SUBS.map(([x, n]) => <button key={x} role="tab" aria-selected={sub === x} data-sub={x} className={`btn sm flex-none ${sub === x ? 'pri' : ''}`} onClick={() => setSub(x)}>{n}</button>)}
        </div>
      </div>
      {card.isError && <p className="alert bad m-0">Chưa tải được hồ sơ: {msg(card.error)}</p>}
      {sub === 'ho' && <Profile key={c.id} c={c} mgr={mgr} onSaved={done} />}
      {sub === 'no' && <CustLedger key={c.id} inline cid={c.id} name={c.name} phone={phonesOf(c)[0]?.n} />}
      {sub === 'hd' && <HdTab k={k} />}
      {sub === 'pk' && <PkTab k={k} />}
      {sub === 'role' && <RoleTab key={c.id} c={c} onPaid={done} />}
      {sub === 'nl' && <NlTab key={c.id} c={c} mgr={mgr} />}
      {dlg === 'debt' && <DebtModal cid={c.id} onClose={() => { setDlg(null); done(); }} />}
      {dlg === 'adj' && <AdjModal who={c.name} cur={c.debt} chu={pos.role === 'chu'} onClose={() => setDlg(null)}
        onSave={async (amt, d, why, appr) => { const no = await pos.custAdj(c.id, amt, d, why, appr); pos.toast(`${no}: ${amt > 0 ? 'tăng' : 'giảm'} nợ ${fmt(Math.abs(amt))}đ`); done(); }} />}
      {dlg === 'ct' && sup && <Offset c={c} sup={sup} onClose={() => setDlg(null)} onDone={done} />}
      {dlg === 'gop' && <MergeModal c={c} onClose={() => { setDlg(null); setTimeout(() => document.getElementById('dt-gop')?.focus(), 0); }} />}
    </section>
  );
}

/* DT-3 C1 tab Hoá đơn: nhãn nguồn, chip Còn nợ / Có trả hàng + tổng, bấm / ↑↓ Enter mở popup chi tiết HĐ tại chỗ (Esc về đúng dòng) */
function HdTab({ k }: { k?: Card }) {
  const [f, setF] = useState<'all' | 'no' | 'ret'>('all'), [inv, setInv] = useState<string | null>(null), [who, setWho] = useState(''); /* NL-1C3 lọc theo người lấy */
  const whos = [...new Set((k?.hd ?? []).map((x) => x.pick).filter(Boolean))] as string[];
  const ls = (k?.hd ?? []).filter((x) => (f === 'all' || (f === 'no' ? x.left > 0 : x.ret)) && (!who || x.pick === who));
  const row = 'flex items-center gap-2 py-1.5 px-1 min-h-11 border-b border-line hover:bg-surface-2 text-left w-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2';
  return (
    <div className="flex flex-col text-[12.5px]" data-testid="dt-hd">
      <div className="flex flex-wrap items-center gap-1.5 mb-1">
        <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] min-w-0" role="group" aria-label="Lọc hoá đơn">
          {([['all', 'Tất cả'], ['no', 'Còn nợ'], ['ret', 'Có trả hàng']] as const).map(([v, n]) => <Chip key={v} data-hf={v} on={f === v} onClick={() => setF(v)}>{n}</Chip>)}</div>
        {whos.length > 0 && <select id="hd-who" className="fld !h-8 !w-auto max-w-full" aria-label="Lọc theo người lấy" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Mọi người lấy</option>{whos.map((x) => <option key={x}>{x}</option>)}</select>}
        <span className="ml-auto whitespace-nowrap num" data-testid="hd-sum">{ls.length} HĐ · <b>{fmt(ls.reduce((a, x) => a + x.total, 0))}đ</b>{who && <> · nợ <b>{fmt(ls.reduce((a, x) => a + x.left, 0))}đ</b></>}</span>
      </div>
      <div onKeyDown={arrows}>{ls.map((x) => <button key={x.no} data-row data-hd={x.no} className={row} onClick={() => setInv(x.no)}>
        <span className="flex-1 min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5"><b className="whitespace-nowrap">{x.no}</b><span className="whitespace-nowrap">{dmy(x.d)}</span>
          {x.src && <span className="tag whitespace-nowrap" data-src>{x.src}</span>}
          {x.left > 0 && <span className="tag bad whitespace-nowrap">còn nợ {fmt(x.left)}</span>}{x.ret && <span className="tag whitespace-nowrap">có trả hàng</span>}
          {x.pick && <span className="text-muted [overflow-wrap:anywhere]" data-pick>người lấy: {x.pick}</span>}</span>
        <N v={x.total} /></button>)}</div>
      {k && !ls.length && <p className="text-muted m-0">{k.hd.length ? 'Không có HĐ khớp lọc.' : 'Chưa có hoá đơn.'}</p>}
      <b className="text-[12px] mt-3 mb-1">HĐ khách lẻ cùng SĐT <span className="font-normal text-muted">(chỉ xem · HĐ không sửa)</span></b>
      <div data-testid="dt-walk" onKeyDown={arrows}>{(k?.walk ?? []).map((x) => <button key={x.no} data-row data-hd={x.no} className={row} onClick={() => setInv(x.no)}>
        <span className="flex-1 min-w-0 truncate"><b className="whitespace-nowrap">{x.no}</b> · <span className="whitespace-nowrap">{dmy(x.d)}</span> · {x.name || 'khách lẻ'} · <span className="whitespace-nowrap">{x.phone}</span></span><N v={x.total} /></button>)}
        {k && !k.walk.length && <p className="text-muted m-0">Không có.</p>}</div>
      {inv && <InvModal no={inv} onClose={() => setInv(null)} acts={<a className="btn pri" data-testid="hd-tra" href={'#/?tra=' + inv}>Đổi / Trả ở POS</a>} />}
    </div>
  );
}

/* DT-3 C2 tab Phiếu khác: chip loại (số phiếu) · tổng trạng thái của loại đang chọn (bấm để lọc tiếp) · dễ quên tô đậm · popup xem nhanh + Mở ở … */
function PkTab({ k }: { k?: Card }) {
  const docs = k?.docs ?? [], [t, setT] = useState(''), [st, setSt] = useState(''), [cur, setCur] = useState<Card['docs'][number] | null>(null);
  const kinds = [...new Set(docs.map((x) => x.k))], ofT = docs.filter((x) => !t || x.k === t);
  const sts = [...ofT.reduce((m, x) => m.set(x.st, (m.get(x.st) ?? 0) + 1), new Map<string, number>())];
  const ls = ofT.filter((x) => !st || x.st === st);
  return (
    <div className="flex flex-col gap-1 text-[12.5px]" data-testid="dt-pk">
      <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] min-w-0" role="group" aria-label="Loại phiếu">
        {[['', 'Tất cả'], ...kinds.map((x) => [x, x])].map(([v, n]) => <Chip key={v} data-pt={v} on={t === v} onClick={() => { setT(v); setSt(''); }}>{n} {v ? docs.filter((x) => x.k === v).length : docs.length}</Chip>)}</div>
      {sts.length > 0 && <div className="flex items-center gap-1 min-w-0"><span className="text-muted flex-none">Trạng thái:</span>
        <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] min-w-0" role="group" aria-label="Trạng thái" data-testid="pk-s">
          {sts.map(([v, n]) => <Chip key={v} data-ps={v} on={st === v} onClick={() => setSt(st === v ? '' : v)}>{n} {v.toLowerCase()}</Chip>)}</div></div>}
      <div onKeyDown={arrows}>{ls.map((x) => <button key={x.no} data-row data-pk={x.no} onClick={() => setCur(x)}
        className="flex items-center gap-2 py-1.5 px-1 min-h-11 border-b border-line hover:bg-surface-2 text-left w-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2">
        <span className="flex-1 min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5"><b className="whitespace-nowrap">{x.no}</b><span className="whitespace-nowrap">{x.k}</span><span className="whitespace-nowrap">{dmy(x.d)}</span>
          {x.x && <span className="text-muted min-w-0 truncate">{x.x}</span>}</span>
        <span className={`tag whitespace-nowrap ${x.hot ? 'bad font-bold' : ''}`} data-st data-hot={x.hot ? 1 : undefined}>{x.st || '—'}</span></button>)}</div>
      {k && !docs.length && <p className="text-muted m-0">Chưa có báo giá, đơn đặt, phiếu sửa, phiếu giao.</p>}
      {cur && <Modal size="sm" title={<>{cur.no} · <span className="font-normal">{cur.k}</span></>} onClose={() => setCur(null)}
        footer={<><button className="btn" onClick={() => setCur(null)}>Đóng <kbd>Esc</kbd></button>
          {docHref(cur.no) && <a className="btn pri flex-1" autoFocus data-testid="pk-go" href={docHref(cur.no)}>Mở ở {docPage(cur.no)}</a>}</>}>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[12.5px]" data-testid="pk-view">
          <span className="text-muted">Trạng thái</span><span><span className={`tag ${cur.hot ? 'bad font-bold' : ''}`}>{cur.st || '—'}</span></span>
          <span className="text-muted">Ngày lập</span><span>{dmy(cur.d)}</span>
          {cur.x && <><span className="text-muted">Tóm tắt</span><span className="break-words">{cur.x}</span></>}
        </div>
      </Modal>}
    </div>
  );
}

/* tab Hồ sơ: lưu cả hồ sơ (PUT), lỗi máy chủ hiện ngay dưới ô (SĐT trùng, còn nợ khi lưu trữ…) */
function Profile({ c, mgr, onSaved }: { c: Customer; mgr: boolean; onSaved: () => void }) {
  const pos = usePos();
  const [f, setF] = useState(() => ({ name: c.name, group: c.group, limit: c.limit, member: c.member, memo: c.memo ?? '', sup: c.sup ?? '' }));
  const [ps, setPs] = useState<Phone[]>(phonesOf(c)), [ad, setAd] = useState(c.addrs ?? []), [ns, setNs] = useState(c.notes);
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const set = (x: Partial<typeof f>) => { setF({ ...f, ...x }); setErr(''); };
  const sups = pos.pur.sup;
  /* gợi ý liên kết: SĐT khách trùng NCC chưa gắn khách nào (không tự gắn) */
  const sug = !f.sup && mgr ? sups.find((s) => !s.cid && ps.some((p) => phoneDup([s], p.n))) : undefined;
  const save = async (arch?: boolean) => {
    if (!f.name.trim()) return setErr('Nhập tên khách');
    const d = phonesOf({ phones: ps }).find((p) => (p.n.replace(/\D/g, '').length < 10 || !/^0/.test(p.n.replace(/\D/g, ''))));
    if (d) return setErr(`SĐT "${d.n}" không đúng (10–11 số, bắt đầu bằng 0)`);
    if (ps.some((p) => !p.n.trim() && p.nm?.trim())) return setErr('Có tên người giữ số nhưng thiếu số');
    setBusy(true);
    try {
      const body = withPhones({ ...c, ...f, name: f.name.trim(), sup: f.sup || null, memo: f.memo.trim(), addrs: ad.filter((a) => a.addr.trim()), notes: ns.filter((n) => n.text.trim()), ...(arch != null ? { arch } : {}) }, ps);
      const r = await api.put<Customer>('sales/customers/' + encodeURIComponent(c.id), body);
      custApply(r); pos.custRefresh(); /* FX-2: bill đang mở giữ bản sao khách → nhận hạn mức, nhóm giá mới ngay */
      if (r.arch) customers.splice(customers.findIndex((x) => x.id === r.id), 1); /* lưu trữ: rời POS, lịch sử còn nguyên */
      if (f.sup !== (c.sup ?? '')) await pos.purReload(); /* NCC hiện "là khách" */
      pos.toast(arch == null ? 'Đã lưu hồ sơ ' + r.name : arch ? `Đã lưu trữ ${r.name} (không hiện ở POS, lịch sử còn nguyên)` : 'Đã bỏ lưu trữ ' + r.name);
      onSaved();
    } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  const lbl = 'text-[12px] text-muted block mb-0.5';
  return (
    <div className="flex flex-col gap-2.5 max-w-[760px]" data-testid="dt-ho"
      onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void save(); } }}>
      <div><label className={lbl} htmlFor="dt-name">Tên khách</label><input id="dt-name" className="fld" value={f.name} onChange={(e) => set({ name: e.target.value })} /></div>
      <div><span className={lbl}>SĐT <span className="text-[11px]">· tối đa 3 · số đầu là số chính</span></span><PhonesEd pre="dt" value={ps} onChange={(x) => { setPs(x); setErr(''); }} /></div>
      <div className="grid gap-2 grid-cols-2">
        <div><label className={lbl} htmlFor="dt-grp">Nhóm giá{!mgr && ' (Chủ / Người nhà)'}</label>
          <select id="dt-grp" className="fld" disabled={!mgr} value={f.group} onChange={(e) => set({ group: e.target.value })}>{[...new Set([...GRA(), f.group])].map((g) => <option key={g}>{g}</option>)}</select></div>
        <div><label className={lbl} htmlFor="dt-lim">Hạn mức nợ (đ){!mgr && ' (Chủ / Người nhà)'}</label>
          <NumInput id="dt-lim" money className="fld text-right num" disabled={!mgr} value={f.limit} onCommit={(v) => set({ limit: v ?? 0 })} /></div>
      </div>
      <label className="flex items-center gap-2 text-[12.5px] min-h-9"><input type="checkbox" id="dt-tv" className="size-4" disabled={!mgr} checked={f.member} onChange={(e) => set({ member: e.target.checked })} /> Khách thành viên (tích điểm)</label>
      {mgr && <div><label className={lbl} htmlFor="dt-sup">Cũng là NCC <span className="text-[11px]">(liên kết, không gộp · xem nợ ròng, cấn trừ)</span></label>
        <select id="dt-sup" className="fld" value={f.sup} onChange={(e) => set({ sup: e.target.value })}>
          <option value="">— không —</option>
          {sups.map((s) => { const taken = !!s.cid && s.cid !== c.id; return <option key={s.id} value={s.id} disabled={taken}>{s.name}{taken ? ' (đã gắn khách khác)' : ''}</option>; })}
        </select>
        {sug && <div className="flex flex-wrap items-center gap-2 mt-1 text-[12px]" data-testid="dt-sug"><span>SĐT <span className="num whitespace-nowrap">{sug.phone}</span> trùng NCC "{sug.name}": cùng một người?</span>
          <button className="btn sm" onClick={() => set({ sup: sug.id })}>Liên kết</button></div>}</div>}
      <div><span className={lbl}>Địa chỉ giao đã nhớ</span>
        <div className="flex flex-col gap-1.5" data-testid="dt-addrs">{ad.map((a, i) => <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-1.5">
          <input className="fld" aria-label={'Địa chỉ ' + (i + 1)} data-addr={i} value={a.addr} onChange={(e) => setAd(ad.map((x, j) => (j === i ? { ...x, addr: e.target.value } : x)))} />
          <button className="btn" aria-label={'Xoá địa chỉ ' + (i + 1)} onClick={() => setAd(ad.filter((_, j) => j !== i))}>Xoá</button></div>)}
          {!ad.length && <span className="text-[12px] text-muted">Chưa có (tự nhớ khi giao hàng).</span>}</div></div>
      <div><label className={lbl} htmlFor="dt-memo">Ghi chú chung <span className="text-[11px]">(không in cho khách)</span></label><input id="dt-memo" className="fld" maxLength={300} value={f.memo} onChange={(e) => set({ memo: e.target.value })} /></div>
      <div><span className={lbl}>Ghi chú đặc thù theo hàng <span className="text-[11px]">(hiện ở POS khi bán hàng đó; thêm mới ở dòng giỏ)</span></span>
        <div className="flex flex-col gap-1.5" data-testid="dt-notes">{ns.map((n, i) => <div key={i} className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)_auto] gap-1.5 items-center">
          <span className="text-[12px] truncate" title={byId(n.pid)?.name ?? n.pid}>{byId(n.pid)?.name ?? n.pid}</span>
          <input className="fld" aria-label={'Ghi chú ' + (i + 1)} value={n.text} onChange={(e) => setNs(ns.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
          <button className="btn" aria-label={'Xoá ghi chú ' + (i + 1)} onClick={() => setNs(ns.filter((_, j) => j !== i))}>Xoá</button></div>)}
          {!ns.length && <span className="text-[12px] text-muted">Chưa có.</span>}</div></div>
      {err && <p className="text-danger text-[12.5px] m-0" role="alert" data-testid="dt-err">{err}</p>}
      <div className="flex flex-wrap gap-1.5 justify-end">
        {mgr && <button className="btn mr-auto" data-testid="dt-arch" disabled={busy} onClick={() => void save(!c.arch)}>{c.arch ? 'Bỏ lưu trữ' : 'Lưu trữ khách'}</button>}
        <button className="btn pri" data-testid="dt-save" disabled={busy} aria-busy={busy} onClick={() => void save()}>{busy ? 'ĐANG LƯU…' : 'LƯU'} <kbd>Ctrl+Enter</kbd></button>
      </div>
      {!mgr && <p className="text-[11.5px] text-muted m-0">Nhân viên: sửa được SĐT, địa chỉ, ghi chú.</p>}
    </div>
  );
}

/* cấn trừ: 2 phiếu điều chỉnh (DCK khách + DC NCC) cùng lúc; Người nhà cần PIN Chủ; in biên bản */
function Offset({ c, sup, onClose, onDone }: { c: Customer; sup: NonNullable<Card['sup']>; onClose: () => void; onDone: () => void }) {
  const pos = usePos(), mx = offMax(c.debt, sup.debt);
  const [v, setV] = useState<number | null>(mx), [note, setNote] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [pin, setPin] = useState(false);
  const [prt, setPrt] = useState<PrintDoc | null>(null);
  const go = async (appr?: string) => {
    if (!v || v <= 0) return setErr('Nhập số tiền cấn trừ');
    if (v > mx) return setErr(`Tối đa ${fmt(mx)}đ (khoản nhỏ hơn của hai bên)`);
    setBusy(true);
    try {
      const r = await api.post<{ dck: string; dc: string; amt: number; cust: Customer; supDebt: number; by: string; at: string }>('sales/offset', { cid: c.id, amt: v, note, appr });
      custApply(r.cust); await pos.purReload(); onDone();
      pos.toast(`Cấn trừ ${fmt(r.amt)}đ: ${r.dck} (khách) + ${r.dc} (NCC)`);
      setPrt({ type: 'Biên bản cấn trừ công nợ', title: 'BIÊN BẢN CẤN TRỪ CÔNG NỢ', no: `${r.dck} · ${r.dc}`, date: r.at, def: 'A5', opts: ['notes', 'sign', 'store'],
        parties: [['Bên (khách / NCC)', `${c.name}${phonesOf(c)[0] ? ' · ' + phonesOf(c)[0].n : ''}`], ['Hồ sơ NCC', sup.name], ['Ghi chú', note || '—'], ['Người duyệt', r.by]],
        totals: [['Khách nợ tiệm trước', c.debt], ['Tiệm nợ NCC trước', sup.debt], ['SỐ TIỀN CẤN TRỪ', r.amt, 'big'], ['Khách còn nợ tiệm', r.cust.debt], ['Tiệm còn nợ NCC', r.supDebt]],
        notes: 'Hai bên đồng ý cấn trừ công nợ qua lại. Không phát sinh thu / chi tiền.', signs: ['Đại diện khách / NCC', 'Chủ cửa hàng'] });
    } catch (e) {
      if (e instanceof ApiErr && e.code === 'need_approval') setPin(true); else setErr(msg(e));
    } finally { setBusy(false); }
  };
  if (prt) return <PrintModal d={prt} onClose={onClose} onPrint={pos.toast} />;
  return (
    <Modal size="sm" title={<>Cấn trừ · <span className="font-normal">{c.name} ↔ {sup.name}</span></>} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ <kbd>Esc</kbd></button><button className="btn pri" data-testid="ct-ok" disabled={busy} aria-busy={busy} onClick={() => void go()}><Printer />CẤN TRỪ <kbd>Ctrl+Enter</kbd></button></>}>
      <div className="flex flex-col gap-2 text-[12.5px]" data-testid="ct" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void go(); } }}>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5"><span>Khách nợ tiệm</span><b className="num text-right">{fmt(c.debt)}</b><span>Tiệm nợ NCC</span><b className="num text-right">{fmt(sup.debt)}</b></div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="text-[12px] text-muted block mb-0.5" htmlFor="ct-a">Số tiền cấn trừ (đ)</label><NumInput id="ct-a" autoFocus money className="fld text-right num" value={v} live={(x) => { setV(x); setErr(''); }} onCommit={setV} /></div>
          <div><label className="text-[12px] text-muted block mb-0.5" htmlFor="ct-n">Ghi chú</label><input id="ct-n" className="fld" maxLength={100} placeholder="vd đối chiếu T10" value={note} onChange={(e) => setNote(e.target.value)} /></div>
        </div>
        <p className="text-[11.5px] text-muted m-0">Một lần lưu lập 2 phiếu điều chỉnh giảm nợ (sổ khách + sổ NCC) · in biên bản · {pos.role === 'chu' ? 'Chủ ghi ngay' : 'Người nhà cần PIN Chủ'}.</p>
        {err && <p className="text-danger m-0" role="alert" data-testid="ct-err">{err}</p>}
      </div>
      {pin && <PinModal chu msg={`Cấn trừ ${fmt(v ?? 0)}đ ${c.name} ↔ ${sup.name}: cần Chủ duyệt`} onOk={(tok) => { setPin(false); void go(tok); }} onClose={() => setPin(false)} />}
    </Modal>
  );
}

/* KH-1C5 · C6 tab "Mua hộ / Giới thiệu" (wireframe kh-1.html): HĐ người này mua hộ / giới thiệu (← → đổi lọc) · Chủ / Người nhà thấy hoa hồng
   (trả hàng trừ theo phần trả) · Trả hoa hồng chỉ Chủ: trừ vào nợ (mặc định khi đang nợ) / tiền mặt / CK, không quá số còn */
interface RoleRow { no: string; d: string; k: 'buyer' | 'ref'; kh: string; total: number; goods: number; payer: boolean; pct?: number; hh?: number; back?: number }
interface Roles { rows: RoleRow[]; hh?: number; paid?: number; left?: number; debt?: number; pays?: { no: string; d: string; amt: number; how: string; doc: string; by: string }[] }
const HOW: Record<string, string> = { no: 'Trừ vào nợ', tm: 'Tiền mặt', ck: 'Chuyển khoản' };
function RoleTab({ c, onPaid }: { c: Customer; onPaid: () => void }) {
  const pos = usePos(), qc = useQueryClient(), [f, setF] = useState<'all' | 'buyer' | 'ref'>('all'), [inv, setInv] = useState<string | null>(null), [pay, setPay] = useState(false);
  const q = useQuery({ queryKey: ['roles', c.id], queryFn: () => api.get<Roles>(`sales/customers/${encodeURIComponent(c.id)}/roles`) });
  const r = q.data, ls = (r?.rows ?? []).filter((x) => f === 'all' || x.k === f);
  const F: ['all' | 'buyer' | 'ref', string][] = [['all', 'Tất cả'], ['buyer', 'Mua hộ'], ['ref', 'Giới thiệu']];
  const fk = (e: React.KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault();
    const n = F[(F.findIndex(([v]) => v === f) + d + 3) % 3][0]; setF(n); (e.currentTarget.querySelector(`[data-rf="${n}"]`) as HTMLElement | null)?.focus(); };
  const row = 'flex items-center gap-2 py-1.5 px-1 min-h-11 border-b border-line hover:bg-surface-2 text-left w-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2';
  return (
    <div className="flex flex-col text-[12.5px]" data-testid="dt-role">
      {q.isError && <p className="alert bad m-0">Chưa tải được: {msg(q.error)}</p>}
      {r?.hh != null && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-1.5 rounded-lg border border-line p-2" data-testid="role-hh">
        <span className="whitespace-nowrap">Hoa hồng <N v={r.hh} /></span><span className="whitespace-nowrap text-muted">đã trả <N v={r.paid ?? 0} /></span>
        <b className="whitespace-nowrap">còn <span className="num" data-testid="role-left">{fmt(r.left ?? 0)}</span></b>
        {pos.role === 'chu' && (r.left ?? 0) > 0 && <button className="btn sm pri ml-auto" id="role-pay" data-testid="role-pay" onClick={() => setPay(true)}>Trả hoa hồng</button>}</div>}
      <div className="flex flex-wrap items-center gap-1.5 mb-1">
        <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] min-w-0" role="group" aria-label="Lọc vai trò" onKeyDown={fk}>
          {F.map(([v, n]) => <Chip key={v} data-rf={v} on={f === v} onClick={() => setF(v)}>{n}</Chip>)}</div>
        <span className="ml-auto whitespace-nowrap num">{ls.length} HĐ</span>
      </div>
      <div onKeyDown={arrows}>{ls.map((x) => <button key={x.no + x.k} data-row data-hd={x.no} className={row} onClick={() => setInv(x.no)}>
        <span className="flex-1 min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5"><b className="whitespace-nowrap">{x.no}</b><span className="whitespace-nowrap">{x.d}</span>
          <span className="tag whitespace-nowrap">{x.k === 'ref' ? 'Giới thiệu' : x.payer ? 'Mua hộ · chịu nợ' : 'Mua hộ'}</span><span className="min-w-0 [overflow-wrap:anywhere]">cho {x.kh}</span>
          {x.hh != null && <span className="block w-full text-muted" data-testid="role-rowhh">HH {x.pct}% · <N v={x.hh} />{!!x.back && <> · <span className="whitespace-nowrap">− <N v={x.back} /> trả hàng</span></>}</span>}</span>
        <N v={x.total} /></button>)}</div>
      {r && !ls.length && <p className="text-muted m-0">{r.rows.length ? 'Không có HĐ khớp lọc.' : 'Chưa mua hộ hay giới thiệu HĐ nào.'}</p>}
      {!!r?.pays?.length && <><b className="text-[12px] mt-3 mb-1">Đã trả hoa hồng</b>
        {r.pays.map((p) => <div key={p.no} className="flex flex-wrap gap-x-2 border-b border-line py-1" data-testid="role-paid"><b className="whitespace-nowrap">{p.no}</b><span>{p.d}</span>
          <span>{HOW[p.how] ?? p.how}{p.doc && ` (${p.doc})`}</span><span className="text-muted">{p.by}</span><span className="ml-auto"><N v={p.amt} /></span></div>)}</>}
      {inv && <InvModal no={inv} onClose={() => setInv(null)} />}
      {pay && r && <HhPayModal c={c} left={r.left ?? 0} debt={r.debt ?? 0} onClose={() => { setPay(false); setTimeout(() => document.getElementById('role-pay')?.focus(), 0); }}
        onDone={(x, t) => { qc.setQueryData(['roles', c.id], x); setPay(false); pos.toast(t); onPaid(); setTimeout(() => document.getElementById('role-pay')?.focus(), 0); }} />}
    </div>
  );
}

function HhPayModal({ c, left, debt, onClose, onDone }: { c: Customer; left: number; debt: number; onClose: () => void; onDone: (r: Roles, t: string) => void }) {
  const [how, setHow] = useState<'no' | 'tm' | 'ck'>(debt > 0 ? 'no' : 'tm'), [amt, setAmt] = useState<number | null>(debt > 0 ? Math.min(left, debt) : left), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const max = how === 'no' ? Math.min(left, debt) : left;
  const ok = async () => {
    if (!amt || amt <= 0 || amt > max) { setErr(`Số tiền từ 1đ tới ${fmt(max)}đ${how === 'no' ? ' (không quá nợ đang có)' : ''}`); document.getElementById('hp-amt')?.focus(); return; }
    setBusy(true); setErr('');
    try { const r = await api.post<Roles & { no: string }>('sales/hh/pay', { cid: c.id, amt, how }); onDone(r, `${r.no}: trả hoa hồng ${fmt(amt)}đ · ${HOW[how]}`); }
    catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  const hk = (e: React.KeyboardEvent) => { const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    const ks = (['no', 'tm', 'ck'] as const).filter((k) => k !== 'no' || debt > 0); if (!d) return; e.preventDefault();
    const n = ks[(ks.indexOf(how) + d + ks.length) % ks.length]; setHow(n); document.getElementById('hp-' + n)?.focus(); };
  return (
    <Modal size="sm" title={'Trả hoa hồng · ' + c.name} onClose={onClose}
      footer={<>{err && <span className="mr-auto text-[12.5px] text-danger" role="alert">{err}</span>}<button className="btn" onClick={onClose}>Huỷ</button>
        <button className="btn pri" id="hp-ok" data-save disabled={busy} onClick={() => void ok()}>Lưu · Enter</button></>}>
      <div className="flex flex-col gap-2 text-[13px]" onKeyDown={(e) => { if (e.key === 'Enter' && !(e.target as HTMLElement).matches('button')) { e.preventDefault(); void ok(); } }}>
        <p className="m-0">Còn phải trả: <b className="num">{fmt(left)}đ</b>{debt > 0 && <> · đang nợ <b className="num">{fmt(debt)}đ</b></>}</p>
        <div className="flex flex-wrap gap-x-3 gap-y-1" role="radiogroup" aria-label="Cách trả" onKeyDown={hk}>
          {(['no', 'tm', 'ck'] as const).map((k) => <label key={k} className={`flex items-center gap-1.5 ${k === 'no' && !debt ? 'opacity-50' : ''}`}>
            <input type="radio" name="hp-how" id={'hp-' + k} checked={how === k} disabled={k === 'no' && !debt} tabIndex={how === k ? 0 : -1}
              onChange={() => { setHow(k); if (k === 'no') setAmt((a) => Math.min(a ?? left, debt)); }} />{HOW[k]}</label>)}</div>
        {how === 'no' && <span className="text-[11.5px] text-muted">Ghi phiếu điều chỉnh giảm nợ (gạch HĐ nợ cũ trước), không đụng quỹ.</span>}
        {how !== 'no' && <span className="text-[11.5px] text-muted">Ghi phiếu chi Sổ quỹ ({HOW[how]}).</span>}
        <div><label className="lbl" htmlFor="hp-amt">Số tiền</label><NumInput id="hp-amt" money autoFocus className="fld !w-40 text-right num" value={amt} live={setAmt} onCommit={setAmt} /></div>
      </div>
    </Modal>
  );
}

/* DT-2C1 Gộp hồ sơ trùng (wireframe hm-lt-dt.html, chỉ Chủ + PIN): hồ sơ đang mở (bị gộp) → hồ sơ chọn (giữ lại). Tìm ↑↓ Enter, xem trước HĐ · nợ · điểm ·
   SĐT (tối đa 3, số thừa vào ghi chú) · địa chỉ; giữ tên, nhóm giá, hạn mức hồ sơ giữ lại; hồ sơ bị gộp lưu trữ "đã gộp vào"; không có huỷ gộp. */
interface MergePv { src: { name: string; hd: number }; dst: { id: string; name: string; hd: number }; hd: number; debt: number; pts: number; phones: Phone[]; extra: string[]; addrs: number; keep: { group: string; limit: number }; diff: string[] }
function MergeModal({ c, onClose }: { c: Customer; onClose: () => void }) {
  const pos = usePos(), qc = useQueryClient(), [q, setQ] = useState(''), [hi, setHi] = useState(0), [pv, setPv] = useState<MergePv | null>(null), [err, setErr] = useState(''), [pin, setPin] = useState(false), [busy, setBusy] = useState(false);
  const qs = q.trim().toLowerCase(), qd = q.replace(/\D/g, ''); /* tên hoặc SĐT (gõ có / không dấu cách) */
  const ls = qs ? customers.filter((x) => x.id !== c.id && x.id !== 'walk' && x.type !== 'nv' && !x.arch
    && (x.name.toLowerCase().includes(qs) || (qd.length >= 3 && phonesOf(x).some((p) => p.n.replace(/\D/g, '').includes(qd))))).slice(0, 8) : [];
  const pick = async (id: string) => { setErr(''); try { setPv(await api.post<MergePv>('sales/merge', { src: c.id, dst: id, preview: true })); } catch (e) { setErr(msg(e)); } };
  const go = async (appr?: string) => {
    if (!pv) return; setBusy(true); setErr('');
    try {
      const r = await api.post<{ cust: Customer }>('sales/merge', { src: c.id, dst: pv.dst.id, appr });
      const i = customers.findIndex((x) => x.id === c.id); if (i >= 0) customers.splice(i, 1);
      custApply(r.cust); void qc.invalidateQueries({ queryKey: ['card'] }); void qc.invalidateQueries({ queryKey: ['cust-arch'] });
      pos.toast(`Đã gộp ${c.name} vào ${pv.dst.name} · hồ sơ cũ lưu trữ, đã ghi nhật ký`);
      location.hash = '#/doi-tac?kh=' + encodeURIComponent(pv.dst.id); onClose();
    } catch (e) { if (e instanceof ApiErr && e.code === 'need_approval') setPin(true); else setErr(msg(e)); } finally { setBusy(false); }
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, Math.min(ls.length - 1, h + (e.key === 'ArrowDown' ? 1 : -1)))); }
    if (e.key === 'Enter' && ls[hi]) { e.preventDefault(); void pick(ls[hi].id); }
  };
  return (
    <Modal size="md" title={'Gộp hồ sơ · ' + c.name} onClose={onClose}
      footer={<>{err && <span className="mr-auto text-[12.5px] text-danger" role="alert">{err}</span>}<button className="btn" onClick={onClose}>Huỷ</button>
        <button className="btn pri" id="gp-ok" disabled={!pv || busy} onClick={() => setPin(true)}>Gộp · cần PIN Chủ</button></>}>
      <div className="flex flex-col gap-2 text-[13px]" data-testid="gp">
        <p className="m-0 text-[12.5px]">Hồ sơ đang mở <b>{c.name}</b> sẽ <b>bị gộp</b> vào hồ sơ chọn dưới đây (giữ lại). Không có nút huỷ gộp.</p>
        <label className="lbl" htmlFor="gp-q">Hồ sơ giữ lại</label>
        <input id="gp-q" className="fld" autoFocus autoComplete="off" placeholder="Gõ tên hoặc SĐT, ↑↓ chọn, Enter xem trước" value={q} onChange={(e) => { setQ(e.target.value); setHi(0); setPv(null); }} onKeyDown={key} />
        {!!ls.length && !pv && <div className="flex flex-col border border-line rounded-lg" role="listbox" aria-label="Hồ sơ giữ lại">{ls.map((x, i) => <button key={x.id} role="option" aria-selected={i === hi} data-gp={x.id}
          className={`text-left px-2 py-1.5 border-b border-line last:border-0 min-w-0 cursor-pointer ${i === hi ? 'bg-primary/10 font-bold' : ''}`} onClick={() => void pick(x.id)}>
          <span className="[overflow-wrap:anywhere]">{x.name}</span> <span className="text-[11.5px] text-muted whitespace-nowrap">{phonesOf(x)[0]?.n ?? ''} · nợ {fmt(x.debt)}</span></button>)}</div>}
        {pv && <div className="rounded-lg border-2 border-fg p-2 flex flex-col gap-1" data-testid="gp-pv">
          <b className="[overflow-wrap:anywhere]">Sau khi gộp vào {pv.dst.name}</b>
          <span>HĐ <b className="num">{pv.hd}</b> ({pv.dst.hd} + {pv.src.hd}) · nợ <b className="num">{fmt(pv.debt)}</b> · điểm <b className="num">{pv.pts}</b> · {pv.addrs} địa chỉ</span>
          <span className="[overflow-wrap:anywhere]">SĐT: {pv.phones.map((p) => p.n).join(' · ')}{!!pv.extra.length && <span className="block text-[11.5px]">Số thừa vào ghi chú: {pv.extra.join(', ')}</span>}</span>
          <span>Giữ nhóm giá <b>{pv.keep.group}</b>, hạn mức <b className="num">{fmt(pv.keep.limit)}</b>{!!pv.diff.length && <span className="text-[11.5px] text-muted"> (khác hồ sơ bị gộp: {pv.diff.join(', ')})</span>}</span>
          <span className="text-[11.5px] text-muted">{c.name} → lưu trữ, ghi "đã gộp vào {pv.dst.name}". Nhật ký ghi đủ số chứng từ chuyển.</span>
          <button className="btn sm self-start" onClick={() => { setPv(null); document.getElementById('gp-q')?.focus(); }}>Chọn hồ sơ khác</button></div>}
      </div>
      {pin && <PinModal chu msg={`Gộp ${c.name} vào ${pv?.dst.name ?? ''}: nhập PIN Chủ`} onClose={() => setPin(false)} onOk={(t) => { setPin(false); void go(t); }} />}
    </Modal>
  );
}

/* NL-1C1 (DUYỆT WIREFRAME nl-1.html; "đồng ý NL-1C1…C3") tab Người lấy hàng: Chủ / Người nhà thêm · Ngưng / Dùng lại (không xoá) · "chỉ người trong danh sách được ghi nợ";
   nhân viên chỉ xem. Máy chủ ghi nhật ký (sales/pick.py). */
function NlTab({ c, mgr }: { c: Customer; mgr: boolean }) {
  const pos = usePos(), [, setTick] = useState(0), [f, setF] = useState({ n: '', p: '', g: '', q: 'tra' as 'tra' | 'no', hm: null as number | null, hh: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const ls = c.pick?.ls ?? [], only = c.pick?.only ?? c.limit > 0;
  const go = async (b: Record<string, unknown>, t: string, focus?: string) => {
    setBusy(true); setErr('');
    try { custApply(await api.post<Customer>(`sales/customers/${c.id}/pick`, b)); setTick((n) => n + 1); pos.toast(t); if (focus) setTimeout(() => document.getElementById(focus)?.focus(), 0); return true; }
    catch (e) { setErr(msg(e)); return false; } finally { setBusy(false); }
  };
  const add = async () => {
    if (!f.n.trim()) { setErr('Gõ tên người lấy'); document.getElementById('nl-fn')?.focus(); return; }
    if (f.p.replace(/\D/g, '').length < 9) { setErr('SĐT chưa đúng'); document.getElementById('nl-fp')?.focus(); return; }
    if (await go({ op: 'add', ...f, hm: f.hm ?? 0 }, `Đã thêm người lấy ${f.n.trim()}`, 'nl-fn')) setF({ n: '', p: '', g: '', q: 'tra', hm: null, hh: '' });
  };
  return <div className="flex flex-col gap-2 text-[12.5px] min-w-0" data-testid="dt-nl">
    {err && <div className="alert bad" role="alert">{err}</div>}
    <label className={`flex items-start gap-2 ${mgr ? 'cursor-pointer' : ''}`}><input type="checkbox" id="nl-only" className="mt-0.5" disabled={!mgr || busy} checked={only}
      onChange={(e) => void go({ op: 'only', v: e.target.checked }, e.target.checked ? 'Đã bật: chỉ người trong danh sách được ghi nợ' : 'Đã tắt: chỉ người trong danh sách được ghi nợ')} />
      <span><b>Chỉ người trong danh sách mới được ghi nợ</b> <span className="text-muted">(người khác ghi nợ cần PIN Chủ / Người nhà · mặc định bật khi khách có hạn mức nợ)</span></span></label>
    <label className={`flex items-start gap-2 ${mgr ? 'cursor-pointer' : ''}`}><input type="checkbox" id="nl-po" className="mt-0.5" disabled={!mgr || busy} checked={!!c.pick?.po}
      onChange={(e) => void go({ op: 'po', v: e.target.checked }, e.target.checked ? 'Đã bật: bắt buộc Số đơn khách' : 'Đã tắt: bắt buộc Số đơn khách')} />
      <span><b>Bắt buộc "Số đơn khách"</b> <span className="text-muted">(PO / phiếu đề nghị của công ty · in lên bill · mặc định tắt)</span></span></label>
    <div className="flex flex-col" data-testid="nl-list">{ls.map((x) => <div key={x.id} data-p={x.id} className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1.5 border-b border-line ${dead(x) ? 'opacity-60' : ''}`}>
      <span className="flex-1 min-w-0 [overflow-wrap:anywhere]"><b>{x.n}</b>{x.g && ' · ' + x.g} · <span className="num whitespace-nowrap">{x.p}</span>
        <span className="block text-[11.5px] text-muted">{qTxt(x)}{x.off ? ' · đã ngưng' : x.hh ? ` · hết hạn ${dmy(x.hh)}` : ''}{x.by && ` · thêm bởi ${x.by}`}</span></span>
      {mgr && <button className="btn sm" id={'nl-off-' + x.id} disabled={busy} onClick={() => void go({ op: x.off ? 'on' : 'off', id: x.id }, `${x.off ? 'Dùng lại' : 'Đã ngưng'} ${x.n}`, 'nl-off-' + x.id)}>{x.off ? 'Dùng lại' : 'Ngưng'}</button>}</div>)}
      {!ls.length && <p className="text-muted m-0">Chưa có người được lấy hàng thay. Ô "Người lấy" ở POS chỉ hiện khi khách có danh sách.</p>}</div>
    {mgr ? <div className="rounded-lg border border-dashed border-line p-2 flex flex-col gap-1.5" data-testid="nl-form" onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'radio') { e.preventDefault(); void add(); } }}>
      <b>Thêm người lấy hàng</b>
      <div className="grid gap-1.5 sm:grid-cols-3">
        <label className="flex flex-col gap-0.5 min-w-0">Tên *<input id="nl-fn" className="fld" maxLength={60} value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })} /></label>
        <label className="flex flex-col gap-0.5 min-w-0">SĐT *<input id="nl-fp" className="fld" inputMode="tel" maxLength={20} value={f.p} onChange={(e) => setF({ ...f, p: e.target.value })} /></label>
        <label className="flex flex-col gap-0.5 min-w-0">Chức vụ / ghi chú<input id="nl-fg" className="fld" maxLength={60} placeholder="VD tài xế" value={f.g} onChange={(e) => setF({ ...f, g: e.target.value })} /></label></div>
      <span role="radiogroup" aria-label="Quyền" className="flex flex-wrap gap-x-3 gap-y-1"><span className="text-muted">Quyền:</span>
        <label className="flex items-center gap-1.5"><input type="radio" name="nl-q" checked={f.q === 'tra'} onChange={() => setF({ ...f, q: 'tra' })} />Chỉ lấy hàng đã trả</label>
        <label className="flex items-center gap-1.5"><input type="radio" name="nl-q" checked={f.q === 'no'} onChange={() => setF({ ...f, q: 'no' })} />Được ghi nợ</label></span>
      <div className="grid gap-1.5 sm:grid-cols-2">
        <label className="flex flex-col gap-0.5 min-w-0">Hạn mức mỗi lần (trống = theo hạn mức khách)<NumInput id="nl-fh" money className="fld" value={f.hm} onCommit={(v) => setF({ ...f, hm: v })} live={(v) => setF({ ...f, hm: v })} /></label>
        <label className="flex flex-col gap-0.5 min-w-0">Hết hạn (trống = không hết hạn)<input id="nl-fe" type="date" className="fld" value={f.hh} onChange={(e) => setF({ ...f, hh: e.target.value })} /></label></div>
      <div><button className="btn pri" id="nl-add" disabled={busy} onClick={() => void add()}>Thêm · Enter</button></div></div>
      : <p className="text-[11.5px] text-muted m-0">Chủ / Người nhà thêm, ngưng người lấy hàng.</p>}
  </div>;
}
