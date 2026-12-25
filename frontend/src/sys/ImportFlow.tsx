/* Bước 2–5 của Nhập Excel (tải file → ghép cột khi file khác mẫu (NX-2) → kiểm tra, chưa ghi gì → xác nhận), dùng chung cho trang Hệ thống › Nhập / xuất (#/nhap-xuat)
   và hộp Nhập ngay tại từng màn (Excel từng danh mục, T-4: một bộ code, không hai bản). Gợi ý sắp xếp (I2), nhóm mới (IMP-14), nghi trùng,
   thuộc tính mới từ trang tính Thuộc tính (T-2) giữ nguyên như trang cũ. step / setStep do nơi dùng giữ (trang có thanh 4 bước). */
import { K } from '../ui/Modal';
import { useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { fmt } from '../lib/pricing';
import { usePos } from '../pos/usePos';
import { cats as catTree } from '../data/mock';
import { ImportMap, mapInit, type MapV, type Need } from './ImportMap';
import { NewCats, ST7, SugTab, UNCAT, type CatRef, type Dec, type NcSet, type Sug } from './ImportSug';

const ST7s = ST7.map((t) => t.split(' (')[0].toLowerCase());

export type Kind = 'dm' | 'ton' | 'kh' | 'ncc' | 'tt' | 'nhom';
export type K = 'new' | 'upd' | 'same' | 'skip' | 'err' | 'dup';
interface Row { r: number; k: K; code: string; role?: 'cha' | 'con'; merged?: number; sg?: number[]; name?: string; cat?: string; attrs?: string; u1?: string; base?: string; cost?: string; stock?: string; barcode?: string;
  vals?: string; unit?: string; qty?: string; phone?: string; grp?: string; addr?: string; debt?: string; pts?: string; mst?: string; ck?: string; err?: { col: string; m: string }; diff?: Record<string, [unknown, unknown]>; dkeys?: string[]; dup?: { pid: string; code: string; name: string } }
type NewAttr = { key: string; label: string; vals: string[]; new: boolean };
interface Check { id: number; rows: Row[]; counts: Record<K | 'all', number>; ferr: string[]; need?: Need; split?: boolean; map?: { sheet: string; hr: number }; sug?: Sug[]; newcats?: { path: string; n: number }[]; uncat?: number; debt?: number; newattrs?: NewAttr[] }
export interface Lot { id: number; no: string; kind: Kind; st: string; by: string; at: string; file: string; counts: Record<K | 'all', number>; doc: string; backup: string; undone_by: string; undone_at: string | null; ncats?: number }

export const KT: Record<K | 'all', string> = { all: 'Tất cả', new: 'Mới', upd: 'Cập nhật', same: 'Không đổi', skip: 'Bỏ qua', err: 'Lỗi', dup: 'Nghi trùng' };
export const KIND: Record<Kind, string> = { dm: 'Danh mục hàng', ton: 'Tồn đầu kỳ', kh: 'Khách hàng + nợ đầu kỳ', ncc: 'Nhà cung cấp + nợ đầu kỳ', tt: 'Thuộc tính dùng chung', nhom: 'Nhóm hàng' };
export const PEOPLE = (k: Kind) => k === 'kh' || k === 'ncc';
const NEWS: Record<Kind, string> = { dm: 'hàng / loại mới', ton: 'dòng tồn đầu (một phiếu TĐ-…)', kh: 'khách mới', ncc: 'NCC mới', tt: 'thuộc tính / giá trị mới', nhom: 'nhóm mới' };
/* cột bảng xem trước ↔ cột Excel có lỗi (err.col) */
const SHOW: Record<Kind, [string, string, string[]][]> = {
  dm: [['code', 'Mã SP', ['code']], ['name', 'Tên hàng', ['name']], ['cat', 'Nhóm', ['cat']], ['attrs', 'Loại', ['a1', 'v1']], ['u1', 'ĐV', ['u1', 'u2', 'f2', 'p2', 'u3', 'f3', 'p3', 'su', 'bu']],
    ['base', 'Giá lẻ', ['base', 'floor']], ['cost', 'Vốn', ['cost', 'cm']], ['stock', 'Tồn đầu', ['stock']], ['barcode', 'Mã vạch', ['barcode']]],
  ton: [['code', 'Mã SP', ['code']], ['vals', 'Loại', ['vals']], ['unit', 'ĐV', ['unit']], ['qty', 'Số lượng', ['qty']], ['cost', 'Vốn đầu kỳ', ['cost']]],
  kh: [['name', 'Tên', ['name', 'nick', 'kind', 'mst', 'org', 'orgaddr']], ['phone', 'SĐT', ['phone']], ['grp', 'Nhóm giá', ['grp', 'type']], ['addr', 'Địa chỉ', ['addr']], ['debt', 'Nợ đầu kỳ', ['debt', 'limit']], ['pts', 'Điểm', ['pts', 'note']]],
  ncc: [['name', 'Tên', ['name']], ['phone', 'SĐT', ['phone']], ['mst', 'MST', ['mst', 'contact']], ['addr', 'Địa chỉ', ['addr']], ['debt', 'Nợ phải trả', ['debt']], ['ck', 'CK %', ['ck']]],
  tt: [['name', 'Thuộc tính', ['attr', 'pre', 'arch']], ['attrs', 'Giá trị', ['val', 'alias']], ['code', 'Mã giá trị', ['code']]],
  nhom: [['name', 'Đường dẫn nhóm', ['path']], ['code', 'Mã nhóm', ['id', 'cm', 'war', 'wn', 'pre']]],
};
const NUM = new Set(['base', 'cost', 'stock', 'qty', 'debt', 'pts', 'ck']);
const show = (v: unknown) => (v == null || v === '' ? '—' : typeof v === 'number' ? fmt(v) : typeof v === 'object' ? JSON.stringify(v) : String(v));
/* NX-2: số dòng trong lô → trang + dòng (file chia trang: Loại từ 100000, Bổ sung từ 200000) */
export const rowAt = (r: number, split?: boolean) => (r >= 200000 ? `Bổ sung ${r - 200000}` : r >= 100000 ? `Loại ${r - 100000}` : split ? `Cơ bản ${r}` : String(r));
export const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/* IMP-P1 C3: thời gian đã chạy (file nghìn dòng mất vài phút) — người dùng biết máy vẫn đang làm, không bấm lại */
function Took() {
  const [t0] = useState(Date.now()), [, tick] = useState(0);
  useEffect(() => { const i = window.setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(i); }, []);
  const s = Math.floor((Date.now() - t0) / 1000);
  return s < 3 ? null : <span className="text-[12px] text-muted" data-testid="took"><span className="whitespace-nowrap">· {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span> · file lớn có thể mất vài phút, đừng bấm lại</span>;
}

export function ImportFlow({ kinds, step, setStep, onLot, inModal, onMap }: { kinds: Kind[]; step: number; setStep: (n: number) => void; onLot?: (l: Lot) => void; inModal?: boolean;
  onMap?: (s: 'need' | 'skip' | null) => void /* NX-2: thanh bước biết có bước Ghép cột không */ }) {
  const pos = usePos(), qc = useQueryClient();
  const [kind, setKind] = useState<Kind>(kinds[0]), [mode, setMode] = useState<'add' | 'upsert'>('upsert');
  const [chk, setChk] = useState<Check | null>(null), [fname, setFname] = useState(''), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [flt, setFlt] = useState<K | 'all' | 'sug'>('all');
  const [more, setMore] = useState(50), [picks, setPicks0] = useState<Record<string, 'new' | 'upd' | 'skip'>>({}), [all, setAll] = useState(true), [done, setDone] = useState<Lot | null>(null);
  const [cerr, setCerr] = useState(''); /* lỗi khi ghi: hiện cố định ở bước Xác nhận (trước: thông báo nhỏ tự tắt, người dùng không kịp đọc) */
  const [over, setOver] = useState(false), [ckind, setCkind] = useState<Kind>(kinds[0]);
  const [need, setNeed] = useState<Need | null>(null), [mv, setMv] = useState<MapV | null>(null);  // NX-2 Ghép cột
  const ppl = PEOPLE(ckind), who = ckind === 'kh' ? 'khách' : 'NCC';
  /* I2 quyết định gợi ý · IMP-14 đổi tên / bỏ nhóm mới; dirty = chưa kiểm tra lại theo quyết định */
  const [dec, setDec0] = useState<Dec>({}), [ren, setRen] = useState<Record<string, string>>({}), [drop, setDrop] = useState<string[]>([]), [into, setInto] = useState<Record<string, string>>({}), [dirty, setDirty] = useState(false), [sge, setSge] = useState<number | null>(null);
  const setDec = (d: Dec) => { setDec0(d); setDirty(true); };
  const file = useRef<HTMLInputElement>(null);
  const kOf = (x: Row): K => (x.k === 'dup' && picks[x.r] ? (picks[x.r] === 'skip' ? 'skip' : picks[x.r] === 'new' ? 'new' : 'upd') : x.k);
  /* nghi trùng: hàng nhiều dòng (máy chủ gắn role + grp) chọn ở dòng nhỏ nhất của hàng (đúng khoá máy chủ đọc), các dòng cùng hàng theo; dòng lẻ chọn riêng.
     Sửa 2026-11-16: trước gom theo Mã SP → file để trống Mã SP (máy cấp mã) dồn mọi dòng nghi trùng vào một ô chọn, máy chủ chặn "còn dòng nghi trùng" */
  const first = (x: Row) => (x.role ? Math.min(...(chk?.rows ?? []).filter((y) => y.role && y.grp === x.grp).map((y) => y.r)) : x.r);
  const rows = (chk?.rows ?? []).map((x) => ({ ...x, k: x.dup && picks[first(x)] ? kOf({ ...x, r: first(x) }) : x.k }));
  const c = rows.reduce((a, x) => ({ ...a, [x.k]: a[x.k] + 1 }), { all: rows.length, new: 0, upd: 0, same: 0, skip: 0, err: 0, dup: 0 } as Record<K | 'all', number>);
  const setPicks = (f: (p: Record<string, 'new' | 'upd' | 'skip'>) => Record<string, 'new' | 'upd' | 'skip'>) => { setPicks0(f); setDirty(true); };
  const opts = () => ({ picks, sug: dec, ren, drop, into });
  /* kiểm tra lại trên máy chủ theo quyết định (không ghi gì): số dòng, lỗi, nhóm mới đúng như lúc ghi */
  /* IMP-P1 C3: đang có lệnh kiểm tra chạy → không gửi chồng (trước: mỗi lần chọn nhóm mới gửi thêm một lần, file 18.000 dòng xếp hàng 10 lần
     chiếm hết máy chủ). Lựa chọn trong lúc chờ gom lại, xong lần đang chạy thì kiểm một lần theo lựa chọn mới nhất. */
  const fly = useRef(false), next = useRef<ReturnType<typeof opts> | null>(null);
  const recheck = async (o = opts()) => {
    if (!chk) return;
    if (fly.current) { next.current = o; return; }
    fly.current = true; setBusy('Đang kiểm tra lại theo lựa chọn…');
    try {
      for (let x: typeof o | null = o; x; x = next.current) { next.current = null; setChk(await api.post<Check>(`imports/${chk.id}/check`, x)); }
      setDirty(false);
    } catch (e) { pos.toast(msgOf(e)); } finally { fly.current = false; next.current = null; setBusy(''); }
  };
  /* HH-9C5: mọi nhóm có sẵn (id, đường dẫn) để "Đưa vào nhóm có sẵn"; nhóm mới trùng tên nhóm có sẵn ở chỗ khác → máy chọn sẵn đưa vào (một lần mỗi nhóm) */
  const tree: CatRef[] = (() => { const out: CatRef[] = []; const walk = (ns: typeof catTree, pre: string[]) => ns.forEach((n) => { const p = [...pre, n.name]; out.push({ id: n.id, path: p.join(' > '), name: n.name, lv: pre.length }); if (n.children?.length) walk(n.children, p); }); walk(catTree, []); return out; })();
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const nn = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
    const add: Record<string, string> = {};
    for (const c of chk?.newcats ?? []) {
      if (seen.current.has(c.path)) continue;
      seen.current.add(c.path);
      const nm = c.path.split(' > ').pop()!, t = tree.find((x) => x.path !== c.path && nn(x.name) === nn(nm) && !tree.some((y) => y.path.startsWith(x.path + ' > ')));
      if (t && !(c.path in into) && !drop.includes(c.path)) add[c.path] = t.id;
    }
    if (Object.keys(add).length) { const n = { ...into, ...add }; setInto(n); void recheck({ ...opts(), into: n }); }
  }, [chk?.newcats]); // eslint-disable-line react-hooks/exhaustive-deps
  const setNc = (p: string, x: NcSet) => {
    const d = x.drop === undefined ? drop : x.drop ? [...new Set([...drop, p])] : drop.filter((y) => y !== p), n = { ...into };
    if (x.into === null) delete n[p]; else if (x.into) n[p] = x.into;
    setDrop(d); setInto(n); void recheck({ ...opts(), drop: d, into: n });
  };
  const paths = (() => { const out: string[] = []; const walk = (ns: typeof catTree, pre: string[]) => ns.forEach((n) => { const p = [...pre, n.name]; if (n.children?.length) walk(n.children, p); else out.push(p.join(' > ')); }); walk(catTree, []); return out; })();
  const dl = (p: string, n: string) => api.download(p, n).then((f) => pos.toast('Đã tải ' + f)).catch((e) => pos.toast(msgOf(e)));

  const send = async (f: File) => {
    if (fly.current) return;
    fly.current = true;
    setErr(''); setChk(null); setNeed(null); setDone(null); setPicks0({}); setDec0({}); setRen({}); setDrop([]); setInto({}); seen.current.clear(); setDirty(false); setSge(null); setFname(f.name); setCkind(kind); setBusy('Đang kiểm tra ' + f.name + '…');
    const fd = new FormData();
    fd.append('file', f); fd.append('kind', kind); fd.append('mode', mode);
    try {
      const r = await api.post<Check>('imports', fd);
      if (r.ferr.length) { setErr(r.ferr.join('\n')); return; }
      if (r.need) { setChk(r); setNeed(r.need); setMv(mapInit(r.need)); onMap?.('need'); setStep(3); return; }  // NX-2: file khác mẫu → Ghép cột
      onMap?.('skip'); shown(r);
    } catch (e) { setErr(msgOf(e)); } finally { fly.current = false; setBusy(''); if (file.current) file.current.value = ''; }
  };
  /* NX-2: kết quả kiểm tra → bước Kiểm tra (lọc sẵn mục cần xem) */
  const shown = (r: Check) => {
    setChk(r); setFlt(r.sug?.length ? 'sug' : r.counts.err ? 'err' : r.counts.dup ? 'dup' : 'all'); setMore(50); setStep(4);
    if (r.sug?.length) setTimeout(() => document.getElementById('sg-0')?.focus(), 30);
  };
  const sendMap = async () => {
    if (!chk || !mv || fly.current) return;
    fly.current = true; setBusy('Đang đọc file theo cách ghép…');
    try {
      const r = await api.post<Check>(`imports/${chk.id}/map`, { sheet: mv.sheet, hr: mv.hr, cols: mv.cols, mem: mv.mem });
      if (r.ferr.length) { pos.toast(r.ferr.join(' · ')); return; }
      setPicks0({}); setDec0({}); setRen({}); setDrop([]); setInto({}); seen.current.clear(); setDirty(false); shown(r);
    } catch (e) { pos.toast(msgOf(e)); } finally { fly.current = false; setBusy(''); }
  };
  const blocked = c.dup ? `${c.dup} dòng nghi trùng chưa chọn cách xử lý (ở bước 3)` : all && c.err ? `Còn ${c.err} dòng lỗi: sửa file rồi tải lại, hoặc chọn "Chỉ nhập dòng đúng"` : !(c.new + c.upd) ? 'Không có dòng nào để ghi' : '';
  const commit = async () => {
    if (!chk || blocked || busy || fly.current) return;
    fly.current = true; setCerr(''); setBusy(c.all >= 500 ? 'Đang sao lưu rồi ghi…' : 'Đang ghi…');
    try {
      const lot = await api.post<Lot>(`imports/${chk.id}/commit`, { all, ...opts() });
      setDone(lot); onLot?.(lot); qc.invalidateQueries({ queryKey: ['catalog'] });
    } catch (e) { setCerr(msgOf(e)); } finally { fly.current = false; setBusy(''); }
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && step === 5 && !done && (inModal || !document.querySelector('[data-modal]'))) { e.preventDefault(); commit(); } };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  });

  const list = flt === 'sug' ? [] : rows.filter((x) => flt === 'all' || x.k === flt);
  const sug = chk?.sug ?? [], sLeft = sug.filter((s) => !dec[s.id]).length, ncs = (chk?.newcats ?? []).filter((x) => !drop.some((d) => x.path === d || x.path.startsWith(d + ' > ')));
  const nas = chk?.newattrs ?? [];
  const goFlt = (k: K | 'all' | 'sug') => { setFlt(k); setMore(50); if (dirty && k !== 'sug') recheck(); };
  const go4 = async () => { if (dirty) await recheck(); setStep(5); };
  const cols = SHOW[chk ? ckind : kind];
  const keyOf: Partial<Record<Kind, string>> = { dm: 'Mã SP', tt: 'tên thuộc tính + giá trị', nhom: 'Mã nhóm (trống: đường dẫn)' };

  return <>
    {step === 2 && <>
      {kinds.length > 1 && <div className="flex gap-2 flex-wrap" role="radiogroup" aria-label="Loại dữ liệu">{kinds.map((k) => (
        <label key={k} className={`flex-1 min-w-[200px] flex gap-2 items-center border-2 rounded-lg px-3 min-h-11 cursor-pointer ${kind === k ? 'border-primary bg-surface-2' : 'border-line'}`} data-testid="xl-kind">
          <input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /><b>{KIND[k]}</b></label>))}</div>}
      {kind !== 'ton' && <div className="flex gap-2 flex-wrap" role="radiogroup" aria-label="Chế độ">{(PEOPLE(kind) ? [['add', 'Chỉ thêm mới', 'SĐT đã có thì bỏ qua'], ['upsert', 'Thêm + cập nhật theo SĐT', 'SĐT đã có thì cập nhật các ô có ghi; ô trống giữ nguyên']] as const
        : [['add', 'Chỉ thêm mới', `${keyOf[kind] ?? 'Mã'} đã có thì bỏ qua`], ['upsert', `Thêm + cập nhật theo ${keyOf[kind] ?? 'mã'}`, 'Đã có thì cập nhật các ô có ghi; ô trống giữ nguyên' + (kind === 'tt' || kind === 'nhom' ? '; không xoá gì' : '')]] as const).map(([v, t, d]) => (
        <label key={v} className={`flex-1 min-w-[200px] flex gap-2 items-start border-2 rounded-lg px-3 py-1.5 cursor-pointer ${mode === v ? 'border-primary bg-surface-2' : 'border-line'}`}>
          <input type="radio" name="mode" value={v} className="mt-1" checked={mode === v} onChange={() => setMode(v)} /><span><b>{t}</b><br /><span className="text-[12px] text-muted">{d}</span></span></label>))}</div>}
      {busy ? <div className="border-2 border-line rounded-lg p-6 text-center" data-testid="busy" aria-live="polite"><b>{busy}</b> <Took /><br /><span className="text-[12px] text-muted">Chưa ghi gì vào dữ liệu.</span></div>
        : <label htmlFor="file" id="drop" className={`block border-[3px] border-dashed rounded-xl p-6 text-center cursor-pointer ${over ? 'border-primary bg-surface-2' : 'border-line'}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) send(f); }}>
          <Upload className="mx-auto mb-1" /><b>Kéo thả file .xlsx / .csv vào đây</b><br />hoặc <span className="btn sm" data-k="f" id="xl-pick" onClick={() => file.current?.click()}>Chọn file…</span><br />
          <span className="text-[12px] text-muted">Tối đa 20.000 dòng · file gốc được lưu cùng lô nhập</span>
          <input ref={file} id="file" type="file" accept=".xlsx,.csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) send(f); }} />
        </label>}
      {err && <div className="border-2 border-danger rounded-lg p-3 whitespace-pre-line" data-testid="ferr" role="alert"><b>Không nhập được {fname}:</b><br />{err}<br /><span className="text-[12px] text-muted">Chưa ghi gì. Sửa file rồi tải lại.</span></div>}
    </>}

    {step === 3 && chk && need && <ImportMap need={need} v={mv!} setV={setMv} fname={fname} kind={ckind} busy={busy} onBack={() => { setChk(null); setNeed(null); onMap?.(null); setStep(2); }} onNext={sendMap} />}

    {step === 4 && chk && <>
      <p className="m-0" data-testid="sum"><b>{fname}</b> · {KIND[ckind]} · <b>{fmt(c.all)} dòng</b>: {(['new', 'upd', 'same', 'skip', 'err', 'dup'] as K[]).filter((k) => c[k]).map((k) => fmt(c[k]) + ' ' + KT[k].toLowerCase()).join(' · ')}</p>
      {ppl && <p className="m-0 text-[12.5px] text-muted" data-testid="debt-sum">Nợ đầu kỳ sẽ ghi: <b className="text-text">{fmt(chk.debt ?? 0)}đ</b> ({ckind === 'kh' ? 'khách nợ tiệm' : 'tiệm nợ NCC'}) · một phiếu NĐ-… vào sổ công nợ</p>}
      {nas.length > 0 && <div className="border-2 border-text rounded-lg px-3 py-2 text-[12.5px]" data-testid="newattr"><b>Thuộc tính mới ({nas.length})</b> từ trang tính <b>Thuộc tính</b>, tạo trước khi ghi hàng:
        {nas.map((a) => <div key={a.key}>{a.new ? <b>{a.label}</b> : a.label}{a.new ? ' (mới)' : ''}: {a.vals.slice(0, 12).join(' · ')}{a.vals.length > 12 ? ` · … ${a.vals.length - 12} giá trị nữa` : ''}</div>)}
        <span className="text-muted">Thuộc tính đã có: chỉ thêm giá trị mới, không xoá, không đổi mã.</span></div>}
      {busy && <div className="border-2 border-line rounded-lg p-2 text-center" data-testid="busy" aria-live="polite"><b>{busy}</b> <Took /> <span className="text-[12px] text-muted">Chưa ghi gì.</span></div>}
      {(chk.newcats?.length || drop.length || Object.keys(into).length) ? <NewCats cats={chk.newcats ?? []} ren={ren} drop={drop} into={into} tree={tree}
        onRen={(p, v) => { const n = { ...ren, [p]: v }; setRen(n); recheck({ ...opts(), ren: n }); }} onSet={setNc} /> : null}
      <div className="flex gap-1 flex-wrap items-center" role="group" aria-label="Lọc">
        {(['all', 'new', 'upd', 'same', 'skip', 'err', 'dup'] as const).filter((k) => k === 'all' || c[k]).map((k) => (
          <button key={k} id={'f-' + k} aria-pressed={flt === k} className={`btn sm ${flt === k ? 'pri' : ''}`} onClick={() => goFlt(k)}>{KT[k]} {fmt(c[k])}</button>))}
        {sug.length > 0 && <button id="f-sug" data-k="g" aria-pressed={flt === 'sug'} className={`btn sm ${flt === 'sug' ? 'pri' : ''}`}
          onClick={() => { goFlt('sug'); const s = sug.find((x) => !dec[x.id]); if (s) setTimeout(() => document.getElementById('sg-' + s.id)?.focus(), 30); }}>Gợi ý sắp xếp {sLeft}/{sug.length}</button>}
        <span className="flex-1" />
        {c.err > 0 && <button className="btn sm" id="b-errf" data-k="e" onClick={() => dl(`imports/${chk.id}/errors`, 'loi.xlsx')}>Tải file lỗi ({c.err} dòng)</button>}
        {c.dup > 0 && <button className="btn sm" id="b-dupnew" onClick={() => setPicks((p) => ({ ...p, ...Object.fromEntries(rows.filter((x) => x.k === 'dup').map((x) => [first(x), 'new' as const])) }))}>Mọi dòng nghi trùng → {ppl ? who + ' mới' : 'hàng mới'}</button>}
      </div>
      {flt === 'sug' ? <SugTab sug={sug} dec={dec} setDec={setDec} edit={sge} setEdit={setSge} paths={paths} /> :
      <div className="overflow-x-auto"><table className="w-full text-[12.5px] border-collapse" data-testid="prev">
        <thead><tr className="bg-surface-2 text-left"><th className="border border-line px-2 py-1 text-right">Dòng</th><th className="border border-line px-2 py-1">Kết quả</th>
          {cols.map(([k, h]) => <th key={k} className={`border border-line px-2 py-1 whitespace-nowrap ${NUM.has(k) ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
        <tbody>{list.slice(0, more).map((x) => (
          <tr key={x.r} data-k={x.k} className={x.k === 'err' ? 'bg-danger/5' : ''}>
            <td className={`border border-line px-2 py-1 text-right num whitespace-nowrap ${x.k === 'err' ? 'border-l-4 border-l-danger' : ''}`}>{rowAt(x.r, chk.split)}</td>
            <td className="border border-line px-2 py-1 min-w-[230px]">
              {x.k === 'err' ? <><b className="text-danger">Lỗi:</b> {x.err!.m}</> : x.dup ? <>
                {x.k === 'dup' && <b>Nghi trùng </b>}{ppl && 'không có SĐT, tên '}giống "{x.dup.name}" ({x.dup.code})
                {first(x) === x.r && <select className="fld !h-8 mt-1 block" aria-label={'Xử lý dòng ' + x.r} id={'dp-' + x.r} value={picks[x.r] ?? ''}
                  onChange={(e) => setPicks((p) => { const n = { ...p }; if (e.target.value) n[x.r] = e.target.value as 'new'; else delete n[x.r]; return n; })}>
                  <option value="">— chọn —</option><option value="new">{ppl ? 'Người khác' : 'Hàng khác'} (thêm mới)</option><option value="upd">Cập nhật vào {ppl ? x.dup.name : x.dup.code}</option><option value="skip">Bỏ dòng này</option></select>}
              </> : x.k === 'upd' && ppl ? 'Cập nhật theo SĐT' : x.k === 'upd' ? <>Cập nhật{x.dkeys?.length ? ': ' + x.dkeys.join(', ') : ''}{x.diff && Object.entries(x.diff).map(([f, [o, n]]) => <div key={f} className="text-[12px]">{f}: <span className="text-muted">{show(o)} →</span> <b>{show(n)}</b></div>)}</>
                : x.k === 'skip' ? (x.merged ? `Gộp vào dòng ${x.merged} (nghi trùng trong file)` : ppl ? 'Bỏ qua: SĐT đã có' : 'Bỏ qua: đã có') : KT[x.k]}
              {!!x.sg?.length && <span className="chip mt-0.5 block w-fit">theo gợi ý: {[...new Set(x.sg.map((i) => ST7s[sug[i]?.t ?? 0]))].join(' · ')}</span>}
            </td>
            {cols.map(([k, , ec]) => { const v = (x as unknown as Record<string, string>)[k], flag = ckind === 'dm' && x.k === 'new' && !!x.name && !v && (k === 'cat' || k === 'u1');
              return <td key={k} className={`border border-line px-2 py-1 ${NUM.has(k) ? 'text-right num whitespace-nowrap' : ''} ${x.err && ec.includes(x.err.col) ? 'outline-2 outline-danger -outline-offset-2 font-bold underline decoration-wavy' : ''}`}>
                {flag ? <span className="font-bold underline decoration-dotted" title={k === 'cat' ? 'Không đoán được nhóm: vào Chưa phân nhóm, gắn cờ cần kiểm' : 'Chưa đoán được đơn vị: mặc định cái'}>{k === 'cat' ? UNCAT : 'cái'} ⚑</span>
                  : k === 'cat' && v && chk.newcats?.some((n) => n.path === v.replace(/\s*[>›/]\s*/g, ' > ')) ? <b>{v}</b> : v || <span className="text-muted">—</span>}</td>; })}
          </tr>))}
          {!list.length && <tr><td colSpan={cols.length + 2} className="border border-line text-center text-muted py-3">Không có dòng nào ở mục này</td></tr>}</tbody></table></div>}
      {list.length > more && <div className="text-center"><button className="btn" id="more" onClick={() => setMore((m) => m + 50)}>Xem thêm 50 dòng (còn {fmt(list.length - more)})</button></div>}
      <div className="sticky bottom-0 bg-surface border-t border-line py-2 flex gap-2 items-center flex-wrap">
        <button className="btn" onClick={() => { setChk(null); setNeed(null); onMap?.(null); setStep(2); }}>← Tải file khác</button>
        {need && <button className="btn" id="ck-remap" onClick={() => setStep(3)}>Sửa ghép cột</button>}<span className="flex-1" /><span className="text-[12px] text-muted">Chưa ghi gì vào dữ liệu</span>
        <button className="btn pri" id="go4" onClick={go4}>Tiếp: xác nhận →</button></div>
    </>}

    {step === 5 && chk && (done ? (
      <div className="border-2 border-text rounded-lg p-3" data-testid="done">
        <h3 className="m-0 text-[15px]">Đã nhập xong lô {done.no}</h3>
        <p className="my-1">{fmt(done.counts.new)} {ckind === 'ton' ? 'dòng tồn đầu' : 'mới'} · {fmt(done.counts.upd)} cập nhật{done.counts.err ? ` · bỏ ${done.counts.err} dòng lỗi` : ''}{ppl && chk.debt ? ` · nợ đầu kỳ ${fmt(chk.debt)}đ` : ''}{done.doc && ` · phiếu ${done.doc}`}</p>
        <p className="text-[12px] text-muted my-1">Sao lưu trước khi ghi: {done.backup || (done.counts.all >= 500 ? 'chưa cấu hình lệnh sao lưu trên máy chủ (BACKUP_CMD)' : 'không cần (dưới 500 dòng)')}. File gốc lưu cùng lô.
          {ckind === 'tt' || ckind === 'nhom' ? ' Lô Thuộc tính / Nhóm hàng chưa hoàn tác được: sửa lại ở màn Hàng hoá (nhật ký có giá trị cũ → mới).' : ' Muốn trả lại như trước: Hoàn tác lô ở Lịch sử (khi chưa có giao dịch dùng tới).'}</p>
        {!inModal && <div className="flex gap-1.5 flex-wrap">{ckind === 'ncc' ? <a className="btn pri" href="#/mua-hang" id="b-open">Mở Mua hàng</a> : !ppl && <a className="btn pri" href="#/hang-hoa" id="b-open">Mở Hàng hoá</a>}<button className="btn" onClick={() => { setChk(null); setDone(null); setStep(2); }}>Nhập file khác</button></div>}
      </div>
    ) : busy ? <div className="border-2 border-line rounded-lg p-6 text-center" data-testid="busy" aria-live="polite"><b>{busy}</b> <Took /><br /><span className="text-[12px] text-muted">Đừng tắt máy. Lỗi giữa chừng thì không ghi gì (tất cả hoặc không).</span></div> : (
      <div className="border border-line rounded-lg p-3 flex flex-col gap-2" data-testid="confirm">
        {cerr && <div className="border-2 border-danger rounded-lg p-2" role="alert" data-testid="cerr"><b>Chưa ghi được:</b> {cerr}<br /><span className="text-[12px] text-muted">Chưa ghi gì vào dữ liệu. Sửa theo lý do trên rồi bấm Nhập lại.</span></div>}
        <p className="m-0"><b>{fname}</b> · sẽ ghi: <b>{fmt(c.new)} {NEWS[ckind]}</b>{c.upd > 0 && <> · <b>{fmt(c.upd)} cập nhật</b></>}{c.skip + c.same > 0 && ` · bỏ qua ${fmt(c.skip + c.same)}`}{c.err > 0 && ` · ${c.err} dòng lỗi`}</p>
        <div className="flex gap-2 flex-wrap" role="radiogroup" aria-label="Cách ghi">
          <label className={`flex-1 min-w-[200px] flex gap-2 items-start border-2 rounded-lg px-3 py-1.5 cursor-pointer ${all ? 'border-primary bg-surface-2' : 'border-line'}`}><input type="radio" id="o-all" name="all" className="mt-1" checked={all} onChange={() => setAll(true)} /><span><b>Tất cả hoặc không</b> (khuyên dùng)<br /><span className="text-[12px] text-muted">Còn một dòng lỗi thì không ghi dòng nào</span></span></label>
          <label className={`flex-1 min-w-[200px] flex gap-2 items-start border-2 rounded-lg px-3 py-1.5 cursor-pointer ${!all ? 'border-primary bg-surface-2' : 'border-line'}`}><input type="radio" id="o-ok" name="all" className="mt-1" checked={!all} onChange={() => setAll(false)} /><span><b>Chỉ nhập dòng đúng</b><br /><span className="text-[12px] text-muted">Bỏ {c.err} dòng lỗi, tải file lỗi để nhập sau</span></span></label>
        </div>
        {ppl && !!chk.debt && <p className="m-0" data-testid="c-debt">Phiếu <b>nợ đầu kỳ NĐ-…</b>: tổng <b>{fmt(chk.debt)}đ</b> ({ckind === 'kh' ? 'khách nợ tiệm' : 'tiệm nợ NCC'}) vào sổ công nợ</p>}
        {ncs.length > 0 && <p className="m-0" data-testid="c-cat">Tạo <b>{ncs.length} nhóm mới</b>: {ncs.map((x) => x.path).join(' · ')}</p>}
        {nas.length > 0 && <p className="m-0" data-testid="c-attr">Tạo / bổ sung <b>{nas.length} thuộc tính</b>: {nas.map((a) => a.label).join(' · ')}</p>}
        {sug.length > 0 && <p className="m-0" data-testid="c-sug">Gợi ý sắp xếp: <b>{sug.filter((s) => dec[s.id]?.st === 'ok').length} đồng ý</b> · {sug.filter((s) => dec[s.id]?.st === 'skip').length} bỏ qua{sLeft > 0 && <> · <b>{sLeft} chưa quyết: giữ như file</b> <button className="btn sm" id="c-sug-back" onClick={() => { setStep(4); setFlt('sug'); }}>Xem lại</button></>}</p>}
        {!!chk.uncat && <p className="text-[12px] text-muted m-0">{chk.uncat} hàng vào <b>{UNCAT}</b>, gắn cờ "cần kiểm" (lọc nhóm này ở Hàng hoá).</p>}
        {c.all >= 500 && <p className="text-[12px] text-muted m-0">Lô từ 500 dòng: máy tự sao lưu dữ liệu trước khi ghi.</p>}
        {blocked && <div className="border-2 border-text rounded-lg px-3 py-2" id="blk" role="alert">{blocked}</div>}
        <div className="flex gap-2"><button className="btn" onClick={() => setStep(4)}>← Xem lại</button><span className="flex-1" />
          <button className="btn pri xl" id="b-go" disabled={!!blocked} onClick={commit}>Nhập {fmt(c.new + c.upd)} dòng<K>Ctrl+Enter</K></button></div>
      </div>))}
  </>;
}

