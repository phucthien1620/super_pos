/* Lát C (DUYỆT WIREFRAME Mua hàng · Sổ chứng từ · Lát C, 2026-10-19; wireframe nhap-hang.html tab Nhà cung cấp):
   hai cột cuộn riêng — trái: ô tìm + lọc Tất cả / Còn nợ + "＋ NCC mới" luôn ở đầu, danh sách cuộn, Tổng nợ ở chân;
   phải: thẻ tóm tắt dính đầu (Còn nợ · Trả nợ · Nhập hàng · Đối chiếu) + tab Công nợ · Sổ nợ · Hồ sơ (nhớ trên máy, Ctrl+← / →).
   Sổ nợ theo NGÀY CHỨNG TỪ (phiếu nhập = ngày HĐ của NCC), kỳ Tháng này · 3 tháng · Năm · Tất cả · Từ … đến … (ô lịch, đến trống = hôm nay).
   Hồ sơ 3 nhóm Liên hệ · Thanh toán · Tài khoản ngân hàng + Ghi chú, sửa tại ô (Enter / rời ô lưu). Điện thoại: danh sách → chi tiết (‹ Danh sách).
   Tab "Hàng chờ trả" và "Bảng giá NCC" của wireframe: app chưa có tính năng (N7 / N8) nên chưa hiện.
   Lát D (DUYỆT WIREFRAME Đối tác · SĐT & điều chỉnh nợ · Lát D): Liên hệ có 3 SĐT [Nhãn][Tên người][Số]; tìm mọi số + tên người ("khớp: …");
   ± Điều chỉnh nợ (Alt+E, Chủ / Người nhà); NCC mới → mở ngay popup với lý do Nợ đầu kỳ; Công nợ có mục Điều chỉnh nợ (in phiếu DC). */
import { MoreList } from '../ui/MoreList';
import { CkTab } from './CkTab';
import { ArrowLeft, CheckCheck, HandCoins, PackagePlus, Plus, Printer, SlidersHorizontal } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { fmt } from '../lib/pricing';
import { debtOf, dmy, docDC, invOff, offIso, overdue, supTxt, termTxt, type Bank, type PurState, type Rc, type Sup } from '../lib/pur';
import { day, drift, full, rcnDoc, rName, sum, type Rcn, type RState } from '../lib/recon';
import { RcnModal } from '../pos/RcnModal';
import { phoneHit, phonesOf, phoneText, who, type Phone } from '../lib/party';
import { PhonesEd } from '../ui/PhonesEd';
import { AdjModal } from '../pos/AdjModal';
import { dm } from '../lib/docs';
import { match } from '../lib/search';
import { ApiErr, MOCK } from '../lib/api';
import { usePos } from '../pos/usePos';
import { byId, customers } from '../data/mock';
import { Modal } from '../ui/Modal';
import { XlBtn } from '../sys/XlMenu';
import type { PrintDoc } from '../ui/Print';

type NT = 'no' | 'pn' | 'so' | 'hs' | 'ck';
const NTS: [NT, string][] = [['no', 'Công nợ'], ['pn', 'Phiếu nhập'], ['so', 'Sổ nợ'], ['hs', 'Hồ sơ'], ['ck', 'Chiết khấu kỳ']]; /* MH-5 · DT-3 C3 Phiếu nhập */
const NTK = 'spos.pur.nt';
type Kk = 'ck' | 'm' | 'q' | 'y' | 'all' | 'c'; /* ck (Lát E): từ ngày sau lần chốt đối chiếu, mặc định khi đã chốt */
const KS: [Kk, string][] = [['m', 'Tháng này'], ['q', '3 tháng'], ['y', 'Năm'], ['all', 'Tất cả'], ['c', 'Từ … đến …']];
const ls = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* riêng tư */ } } };
/* hồ sơ: [trường, nhãn, kiểu (n số · m tiền)] */
const GROUPS: [string, [keyof Sup, string, ('n' | 'm')?][]][] = [
  ['Liên hệ', [['code', 'Mã số (hồ sơ giấy)'], ['name', 'Tên'], ['alias', 'Tên gợi nhớ'], ['phones', 'SĐT (tối đa 3 · nhãn tự đặt · tên người giữ số)'], ['contact', 'Người liên hệ'], ['addr', 'Địa chỉ'], ['mst', 'MST']]],
  ['Thanh toán', [['term', 'Hạn thanh toán (ngày)', 'n'], ['lim', 'Hạn mức nợ (đ)', 'm'], ['ck', 'CK mặc định (%)', 'n']]],
  ['Tài khoản ngân hàng', [['banks', '']]],
];
/* MH-9C2: gợi ý tên ngân hàng (gõ để lọc, gõ tên khác vẫn được) */
const BANKS = ['Vietcombank', 'VietinBank', 'BIDV', 'Agribank', 'Techcombank', 'MB', 'ACB', 'VPBank', 'Sacombank', 'TPBank', 'HDBank', 'VIB', 'SHB', 'OCB', 'SeABank', 'Eximbank', 'MSB', 'LPBank', 'Nam A Bank', 'Bac A Bank', 'Đông Á', 'PVcomBank', 'Kienlongbank', 'Saigonbank'];
const k0 = (fs: [keyof Sup, string, ('n' | 'm')?][]) => fs[0][0];
const Th = ({ children, r }: { children?: React.ReactNode; r?: boolean }) => <th className={`py-1.5 px-1.5 font-medium text-[11.5px] text-muted bg-surface sticky top-0 ${r ? 'text-right' : 'text-left'}`}>{children}</th>;
const Td = ({ children, r, b }: { children?: React.ReactNode; r?: boolean; b?: boolean }) => <td className={`py-1.5 px-1.5 align-top ${r ? 'text-right num' : ''} ${b ? 'font-bold' : ''}`}>{children}</td>;

/* khoảng ngày của kỳ: [from | null, to | null (= hôm nay)] */
function range(k: Kk, f: string, t: string, ck?: string): [string | null, string | null] {
  const d = new Date();
  if (k === 'ck' && ck) return [ck, null];
  if (k === 'm') return [offIso(1 - d.getDate()), null];
  if (k === 'q') return [offIso(-90), null];
  if (k === 'y') return [`${d.getFullYear()}-01-01`, null];
  if (k === 'c') return [f || null, t || null];
  return [null, null];
}

export function SupTab({ onPay, onPn, onPrint, onCust, onOpen = (no) => { location.hash = '#/mua-hang?no=' + no; } }: { onPay: (sid: string, nos?: string[]) => void; onPn: (sid: string) => void; onPrint: (d: PrintDoc) => void;
  onOpen?: (no: string) => void /* DT-3: popup phiếu nhập › Mở ở Mua hàng */; onCust?: (cid: string) => void /* DT-1: Đối tác mở hồ sơ khách tại chỗ */ }) {
  const pos = usePos(), S = pos.pur;
  const [q, setQ] = useState(''), [f, setF] = useState<'all' | 'owe'>('all'), [sel, setSel] = useState<string | null>(() => /[?&](?:ck|ncc)=([\w-]+)/.exec(location.hash)?.[1] ?? null), [det, setDet] = useState(() => /[?&](?:ck|ncc)=/.test(location.hash)); /* DT-1 ?ncc= mở đúng NCC */
  const [nt, setNt0] = useState<NT>(() => (/[?&]ck=/.test(location.hash) ? 'ck' : (ls.get(NTK) as NT) || 'no')), [nw, setNw] = useState<string | null>(null);
  const [kk0, setKk] = useState<Kk | ''>(''), [kf, setKf] = useState(''), [kt, setKt] = useState(''), [rst, setRst] = useState<RState | null>(null), [rcn, setRcn] = useState(false);
  const setNt = (t: NT) => { setNt0(t); ls.set(NTK, t); };
  const list = S.sup.filter((s) => (f !== 'owe' || debtOf(S, s.id) > 0) && match(q, supTxt(s, phoneText(s)))).sort((a, b) => debtOf(S, b.id) - debtOf(S, a.id)); /* MH-9C1 */
  const s = S.sup.find((x) => x.id === sel) ?? list[0];
  const [adj, setAdj] = useState<{ sid: string; why0?: string } | null>(null), [ps, setPs] = useState<Phone[]>([]);
  const [owe, setOwe] = useState<string[]>([]); /* TN-3: phiếu đã tick ở Công nợ (đổi NCC thì bỏ) */
  useEffect(() => setOwe([]), [sel]);
  useEffect(() => { if (/[?&]ck=/.test(location.hash)) history.replaceState(null, '', '#/mua-hang'); }, []); /* MH-5: đã mở đúng NCC › Chiết khấu kỳ */
  useEffect(() => { setPs(phonesOf(s)); }, [s?.id, s?.phones, s?.phone]); // eslint-disable-line react-hooks/exhaustive-deps
  /* MH-9C2: tài khoản 3 ô (Số TK · Tên tài khoản · Ngân hàng), tối đa 3; lưu khi rời khung (máy chủ bắt đủ 3 ô cho tài khoản mới) */
  const bk0 = (x?: Sup): Bank[] => (x?.banks?.length ? x.banks : [x?.bank, x?.bank2, x?.bank3].filter(Boolean).map((n) => ({ n: n!, t: '', b: '' })));
  const [bks, setBks] = useState<Bank[]>([]), [bkErr, setBkErr] = useState('');
  useEffect(() => { setBks(bk0(s)); setBkErr(''); }, [s?.id, s?.banks]); // eslint-disable-line react-hooks/exhaustive-deps
  const saveBks = async () => {
    if (!s) return;
    const v = bks.filter((b) => b.n.trim());
    if (JSON.stringify(v) === JSON.stringify(bk0(s))) return;
    const j = v.findIndex((b) => !(b.t.trim() && b.b.trim()) && !bk0(s).some((o) => o.n === b.n && !(o.t && o.b)));
    if (j >= 0) { setBkErr(`Tài khoản ${v[j].n}: cần Tên tài khoản và Ngân hàng`); document.getElementById(`bk-${bks.indexOf(v[j])}-${v[j].t.trim() ? 'b' : 't'}`)?.focus(); return; }
    try { await pos.purSupSave(s.id, { banks: v }); setBkErr(''); pos.toast('Đã lưu tài khoản ngân hàng'); } catch (e) { setBkErr('Chưa lưu được: ' + (e instanceof ApiErr ? e.message : String(e))); }
  };
  const savePs = async () => {
    if (!s || JSON.stringify(ps.filter((p) => p.n.trim())) === JSON.stringify(phonesOf(s))) return;
    try { await pos.purSupSave(s.id, { phones: ps }); pos.toast('Đã lưu SĐT'); } catch (e) { pos.toast('Chưa lưu được: ' + (e instanceof ApiErr ? e.message : String(e))); setPs(phonesOf(s)); }
  };
  /* Lát E: sổ đủ + các lần chốt (máy chủ), cắt kỳ ở máy; đã chốt thì mặc định kỳ "Từ lần chốt" */
  const [rv, setRv] = useState(0), last = rst?.list[0] ?? null, kk: Kk = kk0 === 'ck' && !last ? 'all' : kk0 || (last ? 'ck' : 'all');
  const [from, to] = range(kk, kf, kt, last ? day(last.to, 1) : undefined), led = rst && sum(rst.rows, from, to ?? offIso(0), kk === 'ck' ? last : null);
  useEffect(() => {
    if (!s || !pos.canCost) return;
    let live = true;
    pos.rcnGet('ncc', s.id).then((l) => live && setRst(l), (e) => { if (live) { setRst(null); pos.toast('Chưa tải được sổ nợ: ' + (e instanceof ApiErr ? e.message : String(e))); } });
    return () => { live = false; };
  }, [s?.id, rv, S.rc, S.pc, S.tn, S.adj]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setKk(''); setRst(null); }, [s?.id]);
  const dr = rst && drift(rst.rows, last), rdoc = (c?: Rcn) => rcnDoc({ kind: 'ncc', name: s!.name, phone: s!.phone, rows: rst!.rows, last: kk === 'ck' ? last : null }, c ? c.from : from, c ? c.to : to ?? offIso(0), c);
  /* Ctrl+← / → đổi tab chi tiết (không khi đang gõ trong ô, trừ ô tìm) */
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || document.querySelector('[data-modal]')) return;
      const a = document.activeElement as HTMLElement | null;
      if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.id !== 'sup-q') return;
      e.preventDefault(); const i = NTS.findIndex((x) => x[0] === nt); setNt(NTS[(i + (e.key === 'ArrowRight' ? 1 : -1) + NTS.length) % NTS.length][0]);
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [nt]); // eslint-disable-line react-hooks/exhaustive-deps
  const addSup = async () => { const n = (nw ?? '').trim(); if (!n) { setNw(null); return; } const id = await pos.purSup(n); setNw(null); setF('all'); setQ(''); setSel(id); setDet(true); setNt('hs'); if (pos.canCost) setAdj({ sid: id, why0: 'Nợ đầu kỳ' }); };
  const save = async (k: keyof Sup, raw: string, kind?: 'n' | 'm') => {
    if (!s) return;
    const v = kind ? (Number(raw.replace(/[^\d.,]/g, '').replace(',', '.')) || 0) : raw.trim();
    if (k === 'name' && !v) { pos.toast('Tên NCC không được trống'); return; }
    if ((s[k] ?? '') === v || (kind && (s[k] ?? 0) === v)) return;
    try { await pos.purSupSave(s.id, { [k]: v }); pos.toast('Đã lưu ' + GROUPS.flatMap((g) => g[1]).concat([['note', 'Ghi chú']]).find((x) => x[0] === k)![1].toLowerCase()); }
    catch (e) { pos.toast('Chưa lưu được: ' + (e instanceof ApiErr ? e.message : String(e))); }
  };
  const tot = S.sup.reduce((a, x) => a + Math.max(0, debtOf(S, x.id)), 0);
  const d = s ? debtOf(S, s.id) : 0, od = s ? overdue(S, s.id) : 0;

  return (
    <main className="flex-1 min-h-0 grid grid-rows-[minmax(0,1fr)] lg:grid-cols-[320px_minmax(0,1fr)] border-t border-line" data-testid="sup-tab">
      {/* cột trái: lọc dính đầu · danh sách cuộn · tổng nợ ở chân */}
      <div className={`flex flex-col min-h-0 lg:border-r border-line ${det ? 'max-lg:hidden' : ''}`} data-testid="sup-list">
        <div className="flex flex-col gap-1.5 p-2.5 border-b border-line">
          <input id="sup-q" className="fld touch-in" aria-label="Tìm NCC" placeholder="Tìm NCC: tên, SĐT (cả 3 số), tên người" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Lọc NCC">
            {([['all', 'Tất cả'], ['owe', 'Còn nợ']] as const).map(([k, n]) => <button key={k} role="radio" aria-checked={f === k} className={`btn sm ${f === k ? 'pri' : ''}`} onClick={() => setF(k)}>{n}</button>)}
            <button className="btn add sm ml-auto" data-testid="sup-new" onClick={() => setNw('')}><Plus />NCC mới</button>
            <XlBtn kind="ncc" title="Nhà cung cấp" unit="NCC" all={S.sup.length} filt={q || f !== 'all' ? list.map((x) => x.id) : null} imp={['ncc']} tpl />
          </div>
          {nw != null && <input className="fld" autoFocus aria-label="Tên NCC mới" placeholder="Tên NCC mới · Enter tạo · Esc huỷ" value={nw} onChange={(e) => setNw(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void addSup(); if (e.key === 'Escape') { e.stopPropagation(); setNw(null); } }} />}
        </div>
        <div className="flex-1 min-h-0 overflow-auto" aria-label="Danh sách NCC">
          {!list.length && <div className="text-center text-muted py-10">Không có NCC</div>}
          {list.map((x) => { const dx = debtOf(S, x.id), ox = overdue(S, x.id); return (
            <button key={x.id} data-sid={x.id} onClick={() => { setSel(x.id); setDet(true); }} aria-current={s?.id === x.id}
              className={`flex w-full items-start gap-2 text-left px-3 py-2 border-b border-line cursor-pointer hover:bg-surface-2 ${s?.id === x.id ? 'bg-primary/8 shadow-[inset_3px_0_0_var(--primary)]' : ''}`}>
              <span className="flex-1 min-w-0"><b>{x.code && <span className="num font-normal text-muted">{x.code} · </span>}{x.name}</b>{x.alias && <span className="text-muted"> ({x.alias})</span>}{(() => { const h = phoneHit(q, x); return h && <span className="tag ml-1" data-testid="ph-hit">khớp: {who(h)} {h.n}</span>; })()}
                <span className="block text-[11.5px] text-muted">{x.phone || 'chưa có SĐT'}{phonesOf(x).length > 1 && ` +${phonesOf(x).length - 1} số`} · {termTxt(x)}</span></span>
              <span className="text-right"><b className="num">{fmt(dx)}</b>{ox > 0 && <><br /><span className="tag bad">quá hạn {ox}</span></>}</span>
            </button>); })}
        </div>
        <div className="px-3 py-2 border-t-2 border-fg text-[12.5px]" data-testid="sup-tot">Tổng nợ NCC: <b className="num text-[16px]">{fmt(tot)}đ</b></div>
      </div>

      {/* cột phải: thẻ tóm tắt dính đầu + tab */}
      <section className={`min-h-0 overflow-auto ${det ? '' : 'max-lg:hidden'}`} aria-label="Chi tiết NCC" data-testid="pur-detail">
        {!s ? <div className="text-muted p-3">Chọn một NCC bên trái</div> : <>
          <div className="sticky top-0 z-[2] bg-surface border-b-2 border-fg px-3 pt-2.5 pb-2 flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="sup-sum">
            <button className="btn ghost sm lg:hidden" onClick={() => setDet(false)}><ArrowLeft />Danh sách</button>
            <div className="flex-[1_1_200px] min-w-0"><b className="text-[18px]">{s.code && <span className="num font-normal text-muted text-[14px]">{s.code} · </span>}{s.name}</b>{s.alias && <span className="text-muted"> ({s.alias})</span>}
              <span className="block text-[11.5px] text-muted">{s.phone || 'chưa có SĐT'} · {termTxt(s)}{s.lim ? ` · hạn mức ${fmt(s.lim)}` : ''}</span>
              {s.cid && <button className="btn ghost sm !px-1" data-testid="sup-cust" onClick={() => (onCust ? onCust(s.cid!) : void (location.hash = '#/doi-tac?kh=' + s.cid))}>là khách: {customers.find((c) => c.id === s.cid)?.name ?? s.cid}</button>}</div>
            <div className="flex flex-col items-end"><span className="text-[11.5px] text-muted">{d < 0 ? 'NCC còn nợ cửa hàng' : 'Còn nợ'}</span><b className="num text-[20px]" data-testid="sup-debt">{fmt(Math.abs(d))}đ</b>
              <span className="flex gap-1">{od > 0 && <span className="tag bad">{od} phiếu quá hạn</span>}{!!s.lim && d > s.lim && <span className="tag bad">vượt hạn mức</span>}</span></div>
            <div className="flex gap-1 flex-wrap">
              {d > 0 && <button className="btn pri" onClick={() => onPay(s.id)}><HandCoins />Trả nợ</button>}
              <button className="btn" onClick={() => onPn(s.id)}><PackagePlus />Nhập hàng</button>
              {pos.canCost && <button className="btn" data-k="r" data-testid="sup-rcn" title="Alt+R" onClick={() => setRcn(true)}><CheckCheck />Đối chiếu & chốt</button>}
              {pos.canCost && <button className="btn" data-k="e" data-testid="sup-adj" title="Alt+E" onClick={() => setAdj({ sid: s.id })}><SlidersHorizontal />± Điều chỉnh nợ</button>}
            </div>
            <div className="basis-full flex gap-1 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Chi tiết NCC" title="Ctrl+← / → đổi tab" data-testid="sup-t">
              {NTS.map(([k, n]) => <button key={k} role="tab" aria-selected={nt === k} data-nt={k} className={`btn sm flex-none ${nt === k ? 'pri' : ''}`} onClick={() => setNt(k)}>{n}</button>)}
            </div>
          </div>
          <div className="p-3 flex flex-col gap-3">
            {nt === 'no' && (() => {
              const rs = S.rc.filter((r) => r.sid === s.id && r.st === 'Đã nhập' && r.payable > r.paid).sort((a, b) => a.off - b.off || a.no.localeCompare(b.no)) /* MH-1: cũ trước (cùng ngày: số phiếu nhỏ trước) */, pcs = S.pc.filter((v) => v.sid === s.id);
              return <>
                <div className="grid grid-cols-[150px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[12.5px] max-w-md"><span className="text-muted">Nợ đầu kỳ · điều chỉnh tăng còn</span><span className="num">{fmt(S.open[s.id] ?? 0)}</span>
                  <span className="text-muted">Trả hàng trừ nợ</span><span className="num">{fmt(S.credit[s.id] ?? 0)}</span></div>
                <div className="flex items-center gap-2"><b className="text-[12px]">Phiếu còn nợ{rs.length > 0 && ` · ${rs.length}`}</b>{/* TN-3: tick từng phiếu → Trả n phiếu đã chọn (hộp Theo phiếu, tick sẵn) */}
                  {pos.canCost && rs.length > 0 && <button className={`btn sm ${owe.length ? 'pri' : ''}`} data-testid="owe-pay" disabled={!owe.length} onClick={() => { onPay(s.id, owe); setOwe([]); }}>Trả {owe.length} phiếu đã chọn</button>}</div>
                {/* MH-1: 5 dòng + Xem thêm; ô tick phiếu đang thu gọn vẫn giữ (owe là danh sách số phiếu) */}
                <MoreList key={'owe' + s.id} id="owe" items={rs} wrap={(rows) => <table className="w-full text-[12.5px] border-collapse" data-testid="sup-owe"><thead><tr className="border-b border-line">{pos.canCost && <Th />}<Th>Phiếu</Th><Th>Ngày HĐ</Th><Th r>Phải trả</Th><Th r>Đã trả</Th><Th r>Còn nợ</Th><Th>Hạn</Th></tr></thead>
                  <tbody>{rs.length ? rows : <tr><td colSpan={7} className="py-2 text-muted">Không còn phiếu nợ</td></tr>}</tbody></table>} row={(r) => <tr key={r.no} className="border-b border-line">{pos.canCost && <Td><input type="checkbox" className="size-4" data-testid="owe-ck" aria-label={'Chọn ' + r.no + ' để trả'} checked={owe.includes(r.no)} onChange={(e) => setOwe(e.target.checked ? [...owe, r.no] : owe.filter((x) => x !== r.no))} /></Td>}<Td>{r.no}{r.inv && <span className="block text-[11px] text-muted">HĐ {r.inv}</span>}</Td><Td>{dmy(offIso(invOff(r)))}</Td><Td r>{fmt(r.payable)}</Td><Td r>{fmt(r.paid)}</Td><Td r b>{fmt(r.payable - r.paid)}</Td>
                    <Td>{dm(r.dueOff)}{(r.dueOff ?? 0) < 0 && <span className="tag bad ml-1">quá hạn</span>}</Td></tr>} />
                {(() => { const ad = (S.adj ?? []).filter((x) => x.sid === s.id); return ad.length > 0 && <><b className="text-[12px]">Điều chỉnh nợ · {ad.length}</b><div data-testid="sup-adjs" className="flex flex-col">
                  <MoreList key={'adj' + s.id} id="adj" items={ad} row={(x) => <div key={x.no} className="flex items-center gap-2 text-[12.5px] border-b border-line py-1"><span className="flex-1">{x.no} · {x.d == null ? 'đầu kỳ' : dm(x.d)} · {x.why} · {x.by}</span>
                    <b className="num">{x.amt > 0 ? '+' : '−'}{fmt(Math.abs(x.amt))}</b><button className="btn ghost sm" aria-label={'In ' + x.no} onClick={() => onPrint(docDC(S, x.no))}><Printer /></button></div>} /></div></>; })()}
                {pos.canCost && <><b className="text-[12px]">Lịch sử chốt đối chiếu{rst?.list.length ? ` · ${rst.list.length}` : ''}</b>{rst?.list.length ? <div data-testid="rcn-hist" className="flex flex-col"><MoreList key={'rcn' + s.id} id="rcn" items={rst.list} row={(c) => <div key={c.no} data-bb={c.no} className="flex items-center gap-2 text-[12.5px] border-b border-line py-1">
                  <span className="flex-1">{c.no} · đến {full(c.to)} · <b className="num">{fmt(c.amt)}đ</b> · {c.who} xác nhận · {c.by}{c.note && <span className="block text-[11px] text-muted">{c.note}</span>}</span>
                  <button className="btn ghost sm" aria-label={'In lại ' + c.no} onClick={() => onPrint(rdoc(c))}><Printer /></button></div>} /></div>
                  : <span className="text-[12.5px] text-muted">Chưa chốt lần nào. Đối chiếu xong bấm Đối chiếu & chốt (Alt+R) để lần sau tự đối chiếu tiếp từ ngày chốt.</span>}</>}
                <b className="text-[12px]">Đã trả gần đây{pcs.length > 0 && ` · ${pcs.length}`}</b>
                {pcs.length ? <div className="flex flex-col" data-testid="sup-pcs"><MoreList key={'pc' + s.id} id="pc" items={pcs} row={(v) => <div key={v.no} className="flex items-center gap-2 text-[12.5px] border-b border-line py-1"><span className="flex-1">{v.no} · {dm(v.d ?? v.off)} · {v.m} · {v.why}</span><b className="num">{fmt(v.amt)}</b></div>} /></div>
                  : <span className="text-[12.5px] text-muted">Chưa có phiếu chi.</span>}
              </>;
            })()}
            {nt === 'so' && <>
              <p className="text-[11.5px] text-muted m-0">Theo ngày chứng từ: phiếu nhập = ngày HĐ của NCC.</p>
              {dr && <div className="alert warn" data-testid="rcn-drift" role="alert"><span><b>Lệch biên bản chốt {dr.c.no} (đến {full(dr.c.to)}):</b> đã chốt {fmt(dr.c.amt)}đ, sổ hiện tính {fmt(dr.cur)}đ. {dr.add.length + dr.chg.length + dr.del.length} chứng từ ghi sau chốt có ngày trong kỳ đã chốt: biên bản cũ giữ nguyên, các chứng từ này vào kỳ sau với nhãn "ghi sau chốt".</span></div>}
              <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Kỳ" data-testid="led-k">
                {[...(last ? [['ck', 'Từ lần chốt ' + dmy(last.to)] as [Kk, string]] : []), ...KS].map(([k, n]) => <button key={k} role="radio" aria-checked={kk === k} data-lk={k} className={`btn sm ${kk === k ? 'pri' : ''}`} onClick={() => setKk(k)}>{n}</button>)}
                {kk === 'c' && <>
                  <label className="text-[12px] inline-flex items-center gap-1">Từ <input type="date" id="lk-f" className="fld !h-8 !w-auto" max={offIso(0)} value={kf} onChange={(e) => setKf(e.target.value)} /></label>
                  <label className="text-[12px] inline-flex items-center gap-1">đến <input type="date" id="lk-t" className="fld !h-8 !w-auto" max={offIso(0)} value={kt} onChange={(e) => setKt(e.target.value)} /></label>
                  {!kt && <span className="text-[11.5px] text-muted">(trống = hôm nay)</span>}</>}
              </div>
              <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse" data-testid="led"><thead><tr className="border-b border-line"><Th>Ngày</Th><Th>Chứng từ</Th><Th>Số HĐ NCC</Th><Th r>Tăng</Th><Th r>Giảm</Th><Th r>Còn nợ</Th></tr></thead>
                <tbody>
                  {led && from && <tr className="border-b border-line" data-testid="led-head"><td colSpan={5} className="py-1.5 px-1.5"><b>Nợ đầu kỳ</b> <span className="text-muted">{kk === 'ck' && last ? `(theo biên bản ${last.no} chốt đến ${full(last.to)})` : `(trước ${dmy(from)})`}</span></td><Td r b>{fmt(led.head)}</Td></tr>}
                  {led?.rows.map((x, i) => <tr key={x.ref + i} className={`border-b border-line ${x.late ? 'clash' : ''}`} data-ref={x.ref} data-lt={x.k} data-late={x.late ? 1 : undefined}>
                    <Td>{x.d ? dmy(x.d) : '—'}{x.inD && <span className="block text-[11px] text-muted">nhập máy {dmy(x.inD)}</span>}</Td>
                    <Td>{rName(x, 'ncc')}{(x.late || (x.why && x.k !== 'pn')) && <span className="block text-[11px] text-muted">{[x.late && 'ghi sau chốt', x.why].filter(Boolean).join(' · ')}</span>}</Td><Td>{x.inv ?? ''}</Td>
                    <Td r>{x.inc ? fmt(x.inc) : ''}</Td><Td r>{x.dec ? fmt(x.dec) : ''}</Td><Td r>{fmt(x.bal ?? 0)}</Td></tr>)}
                  {led && !led.rows.length && <tr><td colSpan={6} className="py-2 text-muted">Không có chứng từ trong kỳ</td></tr>}
                  {led && <tr data-testid="led-end"><td colSpan={5} className="py-1.5 px-1.5"><b>Nợ cuối kỳ</b></td><Td r b>{fmt(led.end)}</Td></tr>}
                </tbody></table></div>
              {!led && <span className="text-muted text-[12.5px]">Đang tải sổ…</span>}
              <div className="flex flex-wrap gap-1">{rst && <button className="btn" data-testid="led-print" onClick={() => onPrint(rdoc())}><Printer />In đối chiếu (kỳ đang xem)</button>}
                {pos.canCost && <button className="btn pri" data-testid="led-rcn" onClick={() => setRcn(true)}><CheckCheck />Đối chiếu & chốt</button>}</div>
            </>}
            {nt === 'pn' && <PnTab key={s.id} S={S} sid={s.id} onOpen={onOpen} />}
            {nt === 'ck' && (MOCK ? <p className="text-[12.5px] text-muted m-0">Chiết khấu kỳ cần máy chủ (bản thật).</p> : <CkTab S={S} sid={s.id} onPn={onPn} />)}
            {nt === 'hs' && <>
              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3" data-testid="sup-prof" key={s.id}>
                {GROUPS.map(([g, fs]) => <fieldset key={g} className="border border-line rounded-lg px-2.5 pb-2.5 pt-1 flex flex-col gap-1.5 min-w-0">
                  <legend className="px-1 font-semibold text-[12.5px]">{g}</legend>
                  {k0(fs) === 'banks' ? <div className="flex flex-col gap-2" data-testid="sup-banks" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) void saveBks(); }}>
                    {bks.map((b, j) => <div key={j} className="grid grid-cols-2 gap-1 min-w-0" data-bk={j}>
                      <label className="flex flex-col text-[11.5px] text-muted gap-0.5 col-span-2">Số TK {j + 1}<input id={`bk-${j}-n`} className="fld !h-8 text-fg num" inputMode="numeric" value={b.n} onChange={(e) => setBks(bks.map((y, i) => (i === j ? { ...y, n: e.target.value } : y)))} /></label>
                      <label className="flex flex-col text-[11.5px] text-muted gap-0.5 min-w-0">Tên tài khoản<input id={`bk-${j}-t`} className="fld !h-8 text-fg uppercase" value={b.t} onChange={(e) => setBks(bks.map((y, i) => (i === j ? { ...y, t: e.target.value } : y)))} /></label>
                      <label className="flex flex-col text-[11.5px] text-muted gap-0.5 min-w-0">Ngân hàng<input id={`bk-${j}-b`} className="fld !h-8 text-fg" list="bk-list" value={b.b} onChange={(e) => setBks(bks.map((y, i) => (i === j ? { ...y, b: e.target.value } : y)))} /></label></div>)}
                    <datalist id="bk-list">{BANKS.map((x) => <option key={x} value={x} />)}</datalist>
                    {bks.length < 3 && <button className="btn sm self-start" data-testid="bk-add" onClick={() => { setBks([...bks, { n: '', t: '', b: '' }]); setTimeout(() => document.getElementById(`bk-${bks.length}-n`)?.focus()); }}><Plus />Thêm tài khoản</button>}
                    {bkErr && <span className="text-danger text-[11.5px] font-semibold" role="alert" data-testid="bk-err">{bkErr}</span>}
                  </div> : fs.map(([k, n, kind]) => k === 'phones' ? <div key={k} className="flex flex-col text-[11.5px] text-muted gap-0.5" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) void savePs(); }}>{n}
                    <PhonesEd pre="nf" compact value={ps} onChange={setPs} onEnter={() => void savePs()} /></div> : <Fragment key={k}><label className="flex flex-col text-[11.5px] text-muted gap-0.5">{n}
                    <input id={'nf-' + k} className={`fld !h-8 text-fg ${kind ? 'text-right num' : ''}`} inputMode={kind ? 'numeric' : undefined} defaultValue={kind === 'm' ? (s[k] ? fmt(Number(s[k])) : '') : String(s[k] ?? '')}
                      onBlur={(e) => void save(k, e.target.value, kind)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
                    {k === 'term' && <label className="flex items-center gap-1.5 text-[12.5px] cursor-pointer"><input id="nf-nodue" type="checkbox" className="size-4" checked={!!s.nodue} onChange={(e) => void pos.purSupSave(s.id, { nodue: e.target.checked }).then(() => pos.toast(e.target.checked ? 'Không tính hạn: vẫn cho nợ, không báo quá hạn (áp phiếu nhập mới)' : 'Tính hạn lại cho phiếu nhập mới'), (x) => pos.toast('Chưa lưu được: ' + (x instanceof ApiErr ? x.message : String(x))))} />
                      <span>Không tính hạn (vẫn cho nợ)</span></label>}</Fragment>)}
                </fieldset>)}
                <fieldset className="border border-line rounded-lg px-2.5 pb-2.5 pt-1 md:col-span-2 xl:col-span-3"><legend className="px-1 font-semibold text-[12.5px]">Ghi chú</legend>
                  <input id="nf-note" className="fld !h-8 w-full" aria-label="Ghi chú" defaultValue={s.note ?? ''} placeholder="VD giao thứ 3, thứ 6" onBlur={(e) => void save('note', e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></fieldset>
              </div>
              <p className="text-[11.5px] text-muted m-0">Sửa tại ô, Enter / rời ô là lưu · CK mặc định tự điền cho hàng chưa từng mua của NCC này</p>
            </>}
          </div>
        </>}
      </section>
      {rcn && s && <RcnModal kind="ncc" id={s.id} name={s.name} phone={s.phone} onClose={() => setRcn(false)} onDone={() => { setKk(''); setRv((v) => v + 1); }} />}
      {adj && (() => { const x = S.sup.find((y) => y.id === adj.sid); return x && <AdjModal who={x.name} cur={debtOf(S, x.id)} sup chu={pos.role === 'chu'} why0={adj.why0} onClose={() => setAdj(null)}
        onSave={async (amt, d, why, appr) => { const dc = await pos.purAdj(x.id, amt, d, why, appr); setNt('no'); pos.toast(`${dc.no}: ${amt > 0 ? 'tăng' : 'giảm'} ${fmt(Math.abs(amt))}đ · nợ còn ${fmt(debtOf(S, x.id) + amt)}đ`); }} />; })()}
    </main>
  );
}

/* DT-3 C3 tab Phiếu nhập của NCC: lọc ngày (nhớ trên máy, mặc định Tháng này) · Còn nợ / Đã trả / Có trả NCC · tổng · popup chi tiết + Mở ở Mua hàng.
   Nhân viên ngoài: máy chủ chỉ gửi phiếu Chờ nhập giá, không tiền → không cột tiền, không tổng tiền. */
type Pd = 'nay' | '7' | 'm' | 'pm' | 'c';
const PDK = 'spos.pur.pnd';
function PnTab({ S, sid, onOpen }: { S: PurState; sid: string; onOpen: (no: string) => void }) {
  const pos = usePos(), mon = pos.canCost;
  const [pd, setPd0] = useState<Pd>(() => (ls.get(PDK) as Pd) || 'm'), [fr, setFr] = useState(offIso(-30)), [to, setTo] = useState(offIso(0));
  const [st, setSt] = useState<'all' | 'no' | 'ok' | 'ret'>('all'), [cur, setCur] = useState<Rc | null>(null);
  const setPd = (v: Pd) => { setPd0(v); ls.set(PDK, v); };
  const m0 = offIso(0).slice(0, 7), pm = (() => { const d = new Date(m0 + '-01T00:00:00'); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })();
  const inD = (r: Rc) => { const d = offIso(r.off); return pd === 'nay' ? r.off === 0 : pd === '7' ? r.off > -7 : pd === 'm' ? d.startsWith(m0) : pd === 'pm' ? d.startsWith(pm) : d >= fr && d <= (to || offIso(0)); };
  const ret = (r: Rc) => S.tn.some((t) => t.from === r.no || t.lines.some((l) => l.src === r.no));
  const left = (r: Rc) => (r.st === 'Đã nhập' ? r.payable - r.paid : 0);
  const rs = S.rc.filter((r) => r.sid === sid && inD(r) && (st === 'all' || (st === 'no' ? left(r) > 0 : st === 'ok' ? r.st === 'Đã nhập' && left(r) <= 0 : ret(r))))
    .sort((a, b) => b.off - a.off || b.no.localeCompare(a.no));
  const chip = (on: boolean) => `btn sm flex-none whitespace-nowrap ${on ? 'pri' : ''}`;
  return (
    <div className="flex flex-col gap-2 text-[12.5px]" data-testid="sup-pn">
      <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] min-w-0" role="group" aria-label="Khoảng ngày">
        {([['nay', 'Hôm nay'], ['7', '7 ngày'], ['m', 'Tháng này'], ['pm', 'Tháng trước'], ['c', 'Tuỳ chọn']] as const).map(([v, n]) =>
          <button key={v} data-pd={v} className={chip(pd === v)} aria-pressed={pd === v} onClick={() => setPd(v)}>{n}</button>)}</div>
      {pd === 'c' && <div className="flex flex-wrap gap-2 items-center"><label className="flex items-center gap-1">Từ <input type="date" id="pn-fr" className="fld !h-9 !w-auto" value={fr} onChange={(e) => setFr(e.target.value)} /></label>
        <label className="flex items-center gap-1">đến <input type="date" id="pn-to" className="fld !h-9 !w-auto" value={to} onChange={(e) => setTo(e.target.value)} /></label></div>}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] min-w-0" role="group" aria-label="Trạng thái phiếu nhập">
          {([['all', 'Tất cả'], ...(mon ? [['no', 'Còn nợ'], ['ok', 'Đã trả']] : []), ['ret', 'Có trả NCC']] as ['all' | 'no' | 'ok' | 'ret', string][]).map(([v, n]) =>
            <button key={v} data-ps={v} className={chip(st === v)} aria-pressed={st === v} onClick={() => setSt(v)}>{n}</button>)}</div>
        <span className="ml-auto whitespace-nowrap num" data-testid="pn-sum">{rs.length} phiếu{mon && <> · nhập <b>{fmt(rs.reduce((a, r) => a + r.payable, 0))}</b> · còn nợ <b>{fmt(rs.reduce((a, r) => a + left(r), 0))}</b></>}</span>
      </div>
      <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse" data-testid="pn-ls"><thead><tr className="border-b border-line">
        <Th>Phiếu</Th><Th>Ngày</Th><Th>Số HĐ NCC</Th><Th r>Mặt hàng</Th>{mon && <><Th r>Tổng</Th><Th r>Còn nợ</Th></>}</tr></thead>
        <tbody>{rs.map((r) => <tr key={r.no} className="border-b border-line hover:bg-surface-2 cursor-pointer" data-pn={r.no} onClick={() => setCur(r)}>
          <td className="py-1 px-1.5"><button className="font-bold whitespace-nowrap min-h-9 text-left cursor-pointer" data-row onClick={(e) => { e.stopPropagation(); setCur(r); }}
            onKeyDown={(e) => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); const t = e.currentTarget.closest('tr')?.[e.key === 'ArrowDown' ? 'nextElementSibling' : 'previousElementSibling']; t?.querySelector<HTMLElement>('[data-row]')?.focus(); }}>{r.no}</button>
            {r.st !== 'Đã nhập' && <span className="tag ml-1 whitespace-nowrap">chờ nhập giá</span>}{ret(r) && <span className="tag ml-1 whitespace-nowrap">trả NCC</span>}</td>
          <td className="py-1 px-1.5 whitespace-nowrap">{dmy(offIso(r.off))}</td><td className="py-1 px-1.5 whitespace-nowrap">{r.inv || '—'}</td><td className="py-1 px-1.5 text-right num">{r.lines.length}</td>
          {mon && <><td className="py-1 px-1.5 text-right num" data-m>{fmt(r.payable)}</td><td className="py-1 px-1.5 text-right num whitespace-nowrap" data-m>{left(r) > 0 ? <b>{fmt(left(r))}</b> : r.st === 'Đã nhập' ? 'đã trả' : '—'}</td></>}</tr>)}
          {!rs.length && <tr><td colSpan={6} className="py-2 text-muted">Không có phiếu nhập trong khoảng này.</td></tr>}</tbody></table></div>
      {cur && <Modal size="md" title={<>{cur.no} · <span className="font-normal">{dmy(offIso(cur.off))}{cur.inv && ' · HĐ NCC ' + cur.inv}</span></>} onClose={() => setCur(null)}
        footer={<><button className="btn" onClick={() => setCur(null)}>Đóng <kbd>Esc</kbd></button><button className="btn pri flex-1" autoFocus data-testid="pn-go" onClick={() => { setCur(null); onOpen(cur.no); }}>Mở ở Mua hàng</button></>}>
        <table className="w-full text-[12.5px] num" data-testid="pn-lines"><thead><tr className="text-muted text-left"><th className="font-medium">Hàng</th><th className="font-medium text-right">SL</th>{mon && <th className="font-medium text-right">Thành tiền</th>}</tr></thead>
          <tbody>{cur.lines.map((l, i) => <tr key={i} className="border-t border-line"><td className="py-1">{byId(l.pid)?.name ?? l.pid}{l.vid ? ' · ' + l.vid : ''}</td><td className="text-right whitespace-nowrap">{l.qty} {l.unit}</td>
            {mon && <td className="text-right">{fmt(l.qty * l.price)}</td>}</tr>)}</tbody></table>
        {mon ? cur.st === 'Đã nhập' && <p className="text-right m-0 mt-2 num">Phải trả <b>{fmt(cur.payable)}</b> · {left(cur) > 0 ? <>còn nợ <b>{fmt(left(cur))}</b></> : 'đã trả đủ'}</p>
          : <p className="text-[11.5px] text-muted m-0 mt-2">Nhân viên: không xem giá nhập.</p>}
      </Modal>}
    </div>
  );
}
