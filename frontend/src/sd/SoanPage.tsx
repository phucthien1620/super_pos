/* P20 Soạn đơn (DUYỆT WIREFRAME soan-don.html, 2026-10-11; "đồng ý SD-1…SD-5", 2026-10-25).
   Người Chủ tick "Chỉ soạn đơn, không thu tiền" đăng nhập là vào thẳng màn này. Điện thoại trước; ≥ 900px dãn 2 cột (kết quả tìm · đã soạn).
   Quét mã / gõ tên → chọn loại, đơn vị, SL hoặc lượng nhỏ (200g, 1 xị), ghi chú dòng; chọn khách; 📨 GỬI QUẦY TÍNH TIỀN (quầy nào rảnh / quầy cụ thể).
   Không thấy giá, tổng, nợ, vốn (máy chủ không gửi; "Được xem giá bán" thì có giá niêm yết). Tab Đơn đã gửi: chờ · đang tính · đã thanh toán HĐ · trả lại sửa.
   F2 ô tìm · ↑↓ Enter chọn · Esc xoá ô tìm · Alt+K khách · Alt+G / Ctrl+Enter gửi. ponytail: chưa quét bằng camera (máy quét / gõ mã). */
import { tbC } from '../ui/tab';
import { Empty } from '../ui/Empty';
import { sure } from '../ui/Sure';
import { useQuery } from '@tanstack/react-query';
import { Lock, UserRoundCog, NotebookPen, Send, UserSearch, Pencil, StickyNote, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { keyBtn, useHardKeys, usePageKeys } from '../ui/Keys';
import { store } from '../data/mock';
import { useSession } from '../auth/Auth';
import { api } from '../lib/api';
import { ago, MACHINE, quayOf, setQuay } from '../lib/mm';
import { fmt } from '../lib/pricing';
import { byRank, match } from '../lib/search';
import { anchors, parseQty } from '../lib/small';
import type { Attr, Bar, Category, Product } from '../lib/types';
import { natural, vn } from '../lib/variant';
import { usePos } from '../pos/usePos';
import { K, Modal } from '../ui/Modal';
import { ScanBtn } from '../ui/Scan';

type St3 = 'con' | 'sap' | 'het';
export interface SdProd { id: string; code: string; name: string; alias: string; spec: string; cat: string; barcode: string; bars: Bar[]; brand: string; units: { n: string; f: number }[]; saleUnit: string;
  small?: Product['small']; pour?: Product['pour']; st3: St3; base?: number; variants?: { attrs: Attr[]; keys: string[]; st3: Record<string, St3>; price?: Record<string, number> } }
export interface SdCust { id: string; name: string; phone: string }
export type SdC = { id: string } | { label: string } | { isNew: true; name: string; phone: string } | null;
export interface SdLine { pid: string; vid: string | null; unit: string; qty: number; as: string | null; note: string }
export interface SdOrder { id: number; cust: SdC; lines: SdLine[]; msg: string; to: string; st: 'cho' | 'dang' | 'tra' | 'xong'; at: number; by: string; back: string; hd: string }
interface Cat { cats: Category[]; pv: boolean; products: SdProd[]; custs: SdCust[] }
interface Draft { lines: SdLine[]; cust: SdC; edit: number | null }

const ST: Record<St3, string> = { con: 'Còn', sap: 'Sắp hết', het: 'Hết' };
const st3 = (s: St3) => <span className={`tag whitespace-nowrap ${s === 'het' ? 'solid' : s === 'sap' ? 'warn' : ''}`}>{ST[s]}</span>;
const asP = (p: SdProd) => p as unknown as Product; /* parseQty / vn / anchors chỉ đọc tên, đơn vị, thuộc tính, mốc lượng nhỏ */
export const sdCust = (c: SdC, cs: { id: string; name: string }[]) => !c ? 'Khách mua nhanh' : 'id' in c ? cs.find((x) => x.id === c.id)?.name ?? 'Khách' : 'isNew' in c ? `Khách mới: ${c.name}${c.phone ? ' · ' + c.phone : ''}` : 'Khách mua nhanh' + (c.label ? ': ' + c.label : '');
const qtyOf = (l: SdLine) => l.as || String(l.qty).replace('.', ',') + ' ' + l.unit;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const EMPTY: Draft = { lines: [], cust: null, edit: null };

export function SoanPage({ top }: { top?: React.ReactNode } = {}) { /* NV-5: top = thanh thẻ của màn nhân viên kỹ thuật */
  const pos = usePos(), s = useSession(), me = s.me!;
  const cat = useQuery({ queryKey: ['sd-cat', me.id], queryFn: () => api.get<Cat>('sd/cat'), staleTime: 60_000, refetchInterval: 120_000 });
  const ord = useQuery({ queryKey: ['sd-orders', me.id], queryFn: () => api.get<{ orders: SdOrder[]; quays: { may: string; quay: string; user: string }[] }>('sd/orders'), refetchInterval: 3000 });
  const [tab, setTab] = useState<'new' | 'sent'>('new'), [q, setQ] = useState(''), [hi, setHi] = useState(0), [dlg, setDlg] = useState<'' | 'cu' | 'send'>(''), [it, setIt] = useState<SdProd | null>(null);
  useHardKeys(['k', 'g']);
  usePageKeys([['F2', 'Đơn mới · về ô tìm'], ['Alt+K', 'Chọn khách'], ['Alt+G · Ctrl+Enter', 'Gửi đơn ra quầy']]);
  const [sd, setSd] = useState<Draft | null>(null), [quay, setQ2] = useState(quayOf() || store.quay), qRef = useRef<HTMLInputElement>(null), last = useRef(new Map<number, string>());
  /* đơn đang soạn tự lưu ở máy chủ (đổi máy / tải lại vẫn còn) */
  useEffect(() => { void api.get<Draft | null>('sd/draft').then((d) => setSd(d?.lines ? d : EMPTY), () => setSd(EMPTY)); }, []);
  useEffect(() => { if (!sd) return; const t = setTimeout(() => void api.put('sd/draft', sd).catch(() => {}), 500); return () => clearTimeout(t); }, [sd]);
  const D = sd ?? EMPTY, C = cat.data, P = C?.products ?? [], cs = C?.custs ?? [], pv = !!C?.pv, orders = ord.data?.orders ?? [];
  const byId = (id: string) => P.find((p) => p.id === id);
  /* trạng thái đơn đổi ở quầy → báo */
  useEffect(() => {
    for (const o of orders) {
      const was = last.current.get(o.id);
      if (was && was !== o.st) pos.toast(o.st === 'dang' ? `${o.by} đang tính đơn ${sdCust(o.cust, cs)}` : o.st === 'xong' ? `✔ Đơn ${sdCust(o.cust, cs)} đã thanh toán HĐ ${o.hd}` : o.st === 'tra' ? `↩ ${o.by.split(' · ')[0]} trả lại đơn: “${o.back}”` : `⏳ Đơn ${sdCust(o.cust, cs)} chờ tính tiền`);
      last.current.set(o.id, o.st);
    }
  }, [ord.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const edit = (f: (d: Draft) => Draft) => setSd((d) => f(d ?? EMPTY));
  const hits = (() => {
    const t = q.trim();
    if (!t) return P.slice(0, 10);
    const bc = P.filter((p) => p.barcode === t || p.bars.some((b) => b.c === t));
    if (bc.length) return bc;
    return byRank(t, P.filter((p) => match(t, `${p.name} ${p.alias} ${p.code} ${p.spec} ${p.brand}`)), (p) => p.name, (p) => p.name + ' ' + p.alias).slice(0, 30);
  })();
  const cur = Math.max(0, Math.min(hi, hits.length - 1));
  const open = (p: SdProd) => setIt(p);
  const qKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setHi(cur + (e.key === 'ArrowDown' ? 1 : -1)); }
    else if (e.key === 'Enter' && hits[cur]) { e.preventDefault(); open(hits[cur]); }
    else if (e.key === 'Escape' && q) { e.preventDefault(); e.stopPropagation(); setQ(''); }
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (document.querySelector('[data-modal]') || (e.altKey && (e.defaultPrevented || keyBtn(e.key.toLowerCase())))) return; /* PK-2: nút cùng chữ đang hiện được ưu tiên */
      if (e.key === 'F2') { e.preventDefault(); setTab('new'); setTimeout(() => qRef.current?.focus()); }
      else if (e.altKey && /^k$/i.test(e.key)) { e.preventDefault(); setDlg('cu'); }
      else if ((e.altKey && /^g$/i.test(e.key)) || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) { e.preventDefault(); if (D.lines.length) setDlg('send'); }
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  });
  const qty = (i: number, d: number) => edit((x) => {
    const l = x.lines[i];
    if (l.as) { pos.toast('Dòng lượng nhỏ: gõ lại lượng ở ô'); return x; }
    const n = Math.round((l.qty + d) * 1000) / 1000;
    return { ...x, lines: n > 0 ? x.lines.map((y, j) => (j === i ? { ...y, qty: n } : y)) : x.lines.filter((_, j) => j !== i) };
  });
  const qtySet = (i: number, v: string) => {
    const l = D.lines[i], p = byId(l.pid); if (!p) return;
    const r = parseQty(asP(p), v);
    if (r.err !== undefined || !(r.qty > 0)) { pos.toast(r.err ?? 'Số lượng không hợp lệ'); edit((x) => ({ ...x })); return; }
    edit((x) => ({ ...x, lines: x.lines.map((y, j) => (j === i ? { ...y, qty: r.qty, as: r.as ?? null, unit: r.unit ?? y.unit } : y)) }));
  };
  const nOpen = orders.filter((o) => o.st !== 'xong').length;
  const priceTxt = (p: SdProd, vid?: string | null) => {
    if (!pv) return null;
    const v = vid ? p.variants?.price?.[vid] : p.variants ? Math.min(...Object.values(p.variants.price ?? {})) : p.base;
    return v != null && isFinite(v) ? <span className="text-[11.5px] text-muted num whitespace-nowrap">{p.variants && !vid ? 'từ ' : ''}{fmt(v)}đ/{p.units[0]?.n}</span> : null;
  };
  const lineName = (l: SdLine) => { const p = byId(l.pid); return p ? p.name + (l.vid ? ' · ' + vn(asP(p), l.vid) : '') : l.pid; };
  const editing = D.edit != null ? orders.find((o) => o.id === D.edit) : undefined;
  const fix = (o: SdOrder) => { setSd({ lines: structuredClone(o.lines), cust: o.cust, edit: o.id }); setTab('new'); };
  if (!C || !sd) return <div className="fixed inset-0 grid place-items-center text-muted" data-testid="sd-loading">{cat.isError ? <div className="text-center">Không tải được danh mục: {errMsg(cat.error)}<br /><button className="btn mt-2" onClick={() => cat.refetch()}>Thử lại</button></div> : 'Đang tải danh mục…'}</div>;
  return (
    <div className="min-h-dvh flex flex-col bg-bg" data-testid="sd">
      {top}
      <header className="flex flex-wrap items-center gap-1.5 px-3 py-1.5 border-b border-line bg-surface">
        <b>Soạn đơn</b>
        <input className="fld !h-7 !w-36 text-[12px]" aria-label="Tên máy này" data-testid="sd-may" value={quay} onChange={(e) => setQ2(e.target.value)} onBlur={() => quay.trim() && setQuay(quay)} title="Tên máy — quầy thấy đơn gửi từ máy này" />
        <span className="tag solid" data-testid="sd-who">{me.name} · {me.kt ? 'kỹ thuật' : 'chỉ soạn'}, không thu tiền</span>
        <span className="flex-1" />
        <button className="btn sm ghost" onClick={s.switchUser} title="Đổi người dùng (Alt+U)"><UserRoundCog />Đổi người</button>
        <button className="btn sm ghost" onClick={s.lock} title="Khoá máy (Alt+L)"><Lock />Khoá</button>
      </header>
      <div className="flex gap-1 px-3 pt-1.5" role="tablist">
        <button role="tab" aria-selected={tab === 'new'} className={tbC(tab === 'new') + ' flex-1 justify-center'} data-testid="t-new" onClick={() => setTab('new')}><NotebookPen className="size-4" aria-hidden />Soạn đơn</button>
        <button role="tab" aria-selected={tab === 'sent'} className={tbC(tab === 'sent') + ' flex-1 justify-center'} data-testid="t-sent" onClick={() => setTab('sent')}><Send className="size-4" aria-hidden />Đơn đã gửi <b className="badge" data-testid="sd-n">{nOpen}</b></button>
      </div>
      <main className="flex-1 w-full max-w-[1100px] mx-auto px-3 pt-2 pb-24">
        {tab === 'sent' ? <div data-testid="sd-sent">
          {!orders.length && <Empty title="Chưa gửi đơn nào" act={<button className="btn pri" onClick={() => setTab('new')}><Plus />Soạn đơn</button>}>Đơn gửi quầy hiện ở đây, kèm quầy đang tính tiền.</Empty>}
          {orders.map((o) => <div key={o.id} data-oid={o.id} className={`rounded-lg border-2 p-2 mb-2 bg-surface ${o.st === 'xong' ? 'border-dashed border-line opacity-75' : 'border-fg'}`}>
            <div className="flex gap-2 items-center"><b className="flex-1 min-w-0">{sdCust(o.cust, cs)}</b><span className="text-[11.5px] text-muted">{ago(o.at)}</span></div>
            <div data-testid="sd-st"><b>{o.st === 'cho' ? `Chờ tính tiền · ${o.to ? ord.data?.quays.find((x) => x.may === o.to)?.quay ?? 'quầy đã chọn' : 'quầy nào rảnh'}` : o.st === 'dang' ? `Đang tính (${o.by})` : o.st === 'xong' ? `✔ Đã thanh toán HĐ ${o.hd}` : `↩ Trả lại sửa · ${o.by.split(' · ')[0]}: “${o.back}”`}</b></div>
            <div className="text-[11.5px] text-muted">{o.lines.map((l) => `${lineName(l)} × ${qtyOf(l)}`).join(' · ')}</div>
            {o.st === 'tra' && <button className="btn pri mt-1.5 min-h-11" data-testid="sd-fix" onClick={() => fix(o)}><Pencil />Sửa lại rồi gửi</button>}
          </div>)}
        </div> : <>
          {editing && <div className="alert warn !flex items-center gap-2 mb-1.5" data-testid="sd-editing">✎ Đang sửa đơn bị trả lại: “{editing.back}”<span className="flex-1" /><button className="btn sm" onClick={() => setSd(EMPTY)}>Bỏ sửa</button></div>}
          <button className="btn w-full !justify-start min-h-12 text-[15px]" data-testid="sd-cust" onClick={() => setDlg('cu')}><UserSearch />Khách:&nbsp;<b>{sdCust(D.cust, cs)}</b>&nbsp;▾<kbd className="ml-auto text-[11px] text-muted">Alt+K</kbd></button>
          <input ref={qRef} id="sd-q" className="fld mt-2 !min-h-12 text-[16px]" autoFocus autoComplete="off" placeholder="Quét mã / gõ tên hàng · F2" aria-label="Tìm hàng" value={q}
            onChange={(e) => { setQ(e.target.value); setHi(0); }} onKeyDown={qKey} />
          {/* QM-1: quét bằng camera → mã vào ô tìm + Enter → hộp số lượng (khung tự đóng) */}
          <div className="flex justify-end mt-1"><ScanBtn className="!h-11 !w-11" target="#sd-q" items={() => P.map((p) => ({ id: p.id, k: null, name: p.name, key: p.code, text: [p.alias, p.spec, p.brand].filter(Boolean).join(' '), codes: [p.code, p.barcode, ...p.bars.map((b) => b.c)].filter(Boolean) }))} /></div>
          <div className="grid gap-2.5 mt-1.5 min-[900px]:grid-cols-2">
            <div className={`min-[900px]:border-r min-[900px]:border-dashed min-[900px]:border-line min-[900px]:pr-2.5 ${q.trim() ? '' : 'max-[899px]:hidden'}`}>
              <div className="text-[11.5px] text-muted my-1">{q.trim() ? `${hits.length} kết quả · ↑↓ Enter chọn` : 'Hàng đầu danh mục'}</div>
              <div data-testid="sd-res">{hits.length ? hits.map((p, i) => <button key={p.id} data-pid={p.id} onClick={() => open(p)}
                className={`flex w-full items-center gap-2 min-h-14 px-2 py-1 border-b border-line text-left cursor-pointer ${i === cur ? 'bg-surface-2' : 'bg-surface hover:bg-surface-2'}`}>
                <span className="flex-1 min-w-0"><b className="block truncate">{p.name}</b><span className="text-[11.5px] text-muted">{p.spec}{p.variants ? ` · ${p.variants.keys.length} loại` : ''}</span></span>{priceTxt(p)}{st3(p.st3)}</button>)
                : <div className="text-center text-muted py-6">Không thấy hàng. Ghi tên vào lời nhắn khi gửi để quầy thêm.</div>}</div>
            </div>
            <div className={q.trim() ? 'max-[899px]:hidden' : ''}>
              <div className="flex items-center gap-1.5"><b className="flex-1">Đã soạn · {D.lines.length} dòng</b>{D.lines.length > 0 && <button className="btn sm ghost" data-testid="sd-clr" onClick={() => void sure(`Xoá ${D.lines.length} dòng đã soạn?`, { d: 'Khách đang chọn giữ nguyên.', ok: 'Xoá hết', bad: true }).then((y) => { if (y) edit((x) => ({ ...x, lines: [] })); })}>Xoá hết</button>}</div>
              <div data-testid="sd-lines">{D.lines.length ? D.lines.map((l, i) => { const p = byId(l.pid); return <SdRow key={i + '|' + l.pid + l.vid + l.qty + l.as} l={l} name={lineName(l)} st={p ? (l.vid ? p.variants?.st3[l.vid] : p.st3) : undefined} price={p ? priceTxt(p, l.vid) : null}
                onQty={(d) => qty(i, d)} onSet={(v) => qtySet(i, v)} onNote={(n) => edit((x) => ({ ...x, lines: x.lines.map((y, j) => (j === i ? { ...y, note: n } : y)) }))} onDel={() => edit((x) => ({ ...x, lines: x.lines.filter((_, j) => j !== i) }))} />; })
                : <div className="text-center text-muted py-6">Chưa có hàng. Quét / gõ tên ở ô tìm.</div>}</div>
              <p className="text-[11.5px] text-muted">Không hiện giá, tổng, nợ: quầy tính theo nhóm giá của khách khi nhận đơn.</p>
            </div>
          </div>
        </>}
      </main>
      <footer className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t-2 border-fg bg-surface px-3 py-2">
        {tab === 'sent' ? <button className="btn pri flex-1 min-h-14 text-[16px]" onClick={() => setTab('new')}><Plus />SOẠN ĐƠN MỚI</button> : <>
          <span className="text-[11.5px] text-muted max-w-[40%]">{sdCust(D.cust, cs)}<br />{D.lines.length} dòng</span>
          <button className="btn pri flex-1 min-h-14 text-[16px]" data-testid="sd-send" disabled={!D.lines.length} onClick={() => setDlg('send')}><Send />GỬI QUẦY TÍNH TIỀN</button></>}
      </footer>
      {it && <ItemModal p={it} cats={C.cats} pv={priceTxt} onClose={() => setIt(null)} onAdd={(l) => {
        edit((x) => {
          const same = !l.as && !l.note && x.lines.findIndex((y) => y.pid === l.pid && y.vid === l.vid && y.unit === l.unit && !y.as && !y.note);
          return same !== false && same > -1 ? { ...x, lines: x.lines.map((y, j) => (j === same ? { ...y, qty: Math.round((y.qty + l.qty) * 1000) / 1000 } : y)) } : { ...x, lines: [...x.lines, l] };
        });
        setIt(null); setQ(''); setHi(0); pos.toast(`Đã thêm ${qtyOf(l)} × ${lineName(l)}`); setTimeout(() => qRef.current?.focus());
      }} />}
      {dlg === 'cu' && <CustModal cs={cs} onClose={() => setDlg('')} onPick={(c) => { edit((x) => ({ ...x, cust: c })); setDlg(''); }} />}
      {dlg === 'send' && <SendModal D={D} cs={cs} quays={ord.data?.quays ?? []} quay={quay} onClose={() => setDlg('')} onSent={(o) => {
        setSd(EMPTY); setDlg(''); setTab('sent'); last.current.set(o.id, o.st); void ord.refetch();
        pos.toast(`Đã gửi ${o.to ? ord.data?.quays.find((x) => x.may === o.to)?.quay ?? 'quầy' : 'quầy'}: chờ tính tiền`);
      }} />}
    </div>
  );
}

function SdRow({ l, name, st, price, onQty, onSet, onNote, onDel }: { l: SdLine; name: string; st?: St3; price: React.ReactNode; onQty: (d: number) => void; onSet: (v: string) => void; onNote: (n: string) => void; onDel: () => void }) {
  const [v, setV] = useState(l.as || String(l.qty).replace('.', ',')), [nt, setNt] = useState<string | null>(null);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 items-center px-1 py-1.5 border-b border-line" data-testid="sd-line">
      <div className="min-w-0"><b>{name}</b><br /><span className="text-[11.5px] text-muted">{l.as ? 'lượng nhỏ ' + l.as : l.unit}</span> {st && st3(st)} {price}</div>
      <div className="flex items-center">
        <button className="btn !w-11 !h-11 !rounded-r-none" aria-label="Giảm" onClick={() => onQty(-1)}>−</button>
        <input className="fld !w-[72px] !h-11 text-center !rounded-none" inputMode="decimal" aria-label="Số lượng" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => onSet(v)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        <button className="btn !w-11 !h-11 !rounded-l-none" aria-label="Tăng" onClick={() => onQty(1)}>＋</button>
      </div>
      <div className="col-span-2 flex flex-wrap gap-1.5 items-center">
        {nt == null ? <button className="btn sm" onClick={() => setNt(l.note)}><StickyNote />{l.note || 'Ghi chú dòng'}</button>
          : <input className="fld !h-8 flex-1 min-w-[160px]" autoFocus aria-label="Ghi chú dòng" value={nt} placeholder="VD: lấy loại tay gạt" onChange={(e) => setNt(e.target.value)}
            onBlur={() => { onNote(nt.trim()); setNt(null); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); else if (e.key === 'Escape') { e.stopPropagation(); setNt(null); } }} />}
        <button className="btn sm ghost" onClick={onDel}>✕ Bỏ</button>
      </div>
    </div>
  );
}

/* chọn hàng: loại · đơn vị · SL / lượng nhỏ · ghi chú dòng */
function ItemModal({ p, cats, pv, onClose, onAdd }: { p: SdProd; cats: Category[]; pv: (p: SdProd, vid?: string | null) => React.ReactNode; onClose: () => void; onAdd: (l: SdLine) => void }) {
  const ks = p.variants ? natural(p.variants.keys) : [];
  const [vid, setVid] = useState<string | null>(ks.length === 1 ? ks[0] : null), [unit, setUnit] = useState(p.saleUnit || p.units[0]?.n), [q, setQ] = useState('1'), [note, setNote] = useState(''), [err, setErr] = useState('');
  const sm = anchors(asP(p), cats), u0 = p.units[0]?.n;
  const add = () => {
    if (p.variants && !vid) { setErr('Chọn loại trước'); return; }
    const r = parseQty(asP(p), q);
    if (r.err !== undefined || !(r.qty > 0)) { setErr(r.err ?? 'Gõ số lượng'); return; }
    onAdd({ pid: p.id, vid, unit: r.unit ?? unit, qty: r.qty, as: r.as ?? null, note: note.trim() });
  };
  const enter = (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
  return (
    <Modal ce size="sm" title={p.name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" data-testid="it-add" onClick={add}>THÊM VÀO ĐƠN<K>Enter</K></button></>}>
      <div data-testid="sd-it">
        <p className="text-[11.5px] text-muted mt-0">{p.spec}</p>
        {ks.length > 0 && <><span className="lbl">Chọn loại</span><div className="flex flex-wrap gap-1 max-h-[220px] overflow-auto" role="radiogroup">{ks.map((k) =>
          <button key={k} role="radio" aria-checked={vid === k} data-vid={k} className={`btn sm min-h-11 ${vid === k ? 'pri' : ''}`} onClick={() => setVid(k)}>{vn(asP(p), k)} {st3(p.variants!.st3[k])} {pv(p, k)}</button>)}</div></>}
        {p.units.length > 1 && <><span className="lbl">Đơn vị</span><div className="inline-flex gap-1 flex-wrap">{p.units.map((x) => <button key={x.n} className={`btn sm ${unit === x.n ? 'pri' : ''}`} aria-pressed={unit === x.n} onClick={() => setUnit(x.n)}>{x.n}</button>)}</div></>}
        <label className="lbl" htmlFor="it-q">Số lượng{sm.length ? ` hoặc lượng nhỏ (VD ${u0 === 'kg' ? '200g, 3 lạng' : u0 === 'lít' || p.pour ? '1 xị, 500ml' : u0 === 'm' ? '3 tấc' : '0,5'})` : ''}</label>
        <input id="it-q" className="fld" inputMode="decimal" autoFocus value={q} onFocus={(e) => e.target.select()} onChange={(e) => { setQ(e.target.value); setErr(''); }} onKeyDown={enter} />
        <label className="lbl" htmlFor="it-n">Ghi chú dòng (tuỳ chọn)</label>
        <input id="it-n" className="fld" value={note} placeholder="VD: lấy loại tay gạt" onChange={(e) => setNote(e.target.value)} onKeyDown={enter} />
        {err && <p className="text-danger text-xs mt-1" role="alert" id="it-err">{err}</p>}
      </div>
    </Modal>
  );
}

/* chọn khách: tìm SĐT / tên · khách mua nhanh + nhãn · khách mới (quầy ghi tên + SĐT vào bill) — không hiện nợ, nhóm giá */
function CustModal({ cs, onClose, onPick }: { cs: SdCust[]; onClose: () => void; onPick: (c: SdC) => void }) {
  const [q, setQ] = useState(''), [lb, setLb] = useState(''), [nn, setNn] = useState(''), [np, setNp] = useState(''), [err, setErr] = useState('');
  const l = cs.filter((c) => match(q, c.name + ' ' + c.phone)).slice(0, 50);
  return (
    <Modal size="sm" title="Chọn khách" onClose={onClose}>
      <div data-testid="sd-cu">
        <input className="fld" autoFocus aria-label="Tìm khách theo SĐT hoặc tên" placeholder="Gõ SĐT hoặc tên" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && l[0]) onPick({ id: l[0].id }); }} />
        <div className="mt-1.5 flex flex-col">{q.trim() && l.map((c) => <button key={c.id} className="text-left px-2 py-1.5 min-h-11 border-b border-line hover:bg-surface-2 cursor-pointer" onClick={() => onPick({ id: c.id })}><b>{c.name}</b><br /><span className="text-[11.5px] text-muted">{c.phone}</span></button>)}
          {q.trim() && !l.length && <div className="text-muted text-center py-2">Không thấy khách</div>}</div>
        <div className="rounded-lg border border-line p-2 mt-2"><b>Khách mua nhanh</b> + nhãn gợi nhớ
          <input className="fld mt-1" aria-label="Nhãn khách mua nhanh" placeholder="VD: áo xanh, xe tải" value={lb} onChange={(e) => setLb(e.target.value)} />
          <button className="btn mt-1" data-testid="cu-walk" onClick={() => onPick(lb.trim() ? { label: lb.trim() } : null)}>Dùng khách mua nhanh</button></div>
        <div className="rounded-lg border border-dashed border-line p-2 mt-2"><b>＋ Khách mới</b> <span className="text-[11.5px] text-muted">(quầy ghi tên + SĐT vào bill; Chủ tạo hồ sơ khách sau nếu cần)</span>
          <input className="fld mt-1" aria-label="Tên khách mới" placeholder="Tên" value={nn} onChange={(e) => setNn(e.target.value)} />
          <input className="fld mt-1" inputMode="tel" aria-label="SĐT khách mới" placeholder="SĐT" value={np} onChange={(e) => setNp(e.target.value)} />
          {err && <p className="text-danger text-xs mt-1" role="alert">{err}</p>}
          <button className="btn mt-1" data-testid="cu-new" onClick={() => (nn.trim() ? onPick({ isNew: true, name: nn.trim(), phone: np.trim() }) : setErr('Gõ tên khách'))}>Dùng khách mới</button></div>
      </div>
    </Modal>
  );
}

/* gửi quầy: quầy nào rảnh (mặc định, mọi quầy thấy, ai nhận trước tính trước) hoặc quầy đang mở cụ thể + lời nhắn */
function SendModal({ D, cs, quays, quay, onClose, onSent }: { D: Draft; cs: SdCust[]; quays: { may: string; quay: string; user: string }[]; quay: string; onClose: () => void; onSent: (o: SdOrder) => void }) {
  const [to, setTo] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const go = async () => {
    setBusy(true);
    try { onSent(await api.post<SdOrder>('sd/orders', { may: MACHINE, quay, cust: D.cust, lines: D.lines, msg: msg.trim(), to, edit: D.edit })); }
    catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal ce fit size="sm" title="Gửi quầy tính tiền" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" data-testid="sd-go" disabled={busy} onClick={() => void go()}>GỬI</button></>}>
      <div data-testid="sd-to">
        <p className="text-[11.5px] text-muted mt-0">{sdCust(D.cust, cs)} · {D.lines.length} dòng{D.edit != null ? ' · gửi lại đơn đã sửa' : ''}</p>
        <div role="radiogroup" className="flex flex-col gap-1">{[{ may: '', quay: 'Quầy nào rảnh', user: '' }, ...quays].map((c) => <label key={c.may} className="flex items-center gap-2 rounded border border-line px-2 py-1.5 min-h-11 cursor-pointer">
          <input type="radio" name="sdto" checked={to === c.may} onChange={() => setTo(c.may)} /> <b>{c.quay}</b> <span className="text-[11.5px] text-muted">{c.may ? `● đang mở · ${c.user}` : 'mọi quầy thấy, ai nhận trước tính trước'}</span></label>)}</div>
        <label className="lbl" htmlFor="sd-msg">Lời nhắn cho quầy (tuỳ chọn)</label>
        <input id="sd-msg" className="fld" autoFocus placeholder="VD: khách chờ ngoài bãi, xe tải" value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void go(); } }} />
        {err && <p className="text-danger text-xs mt-1" role="alert">{err}</p>}
      </div>
    </Modal>
  );
}
