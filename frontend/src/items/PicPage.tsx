/* ANH-1 Thêm ảnh nhanh ("DUYỆT WIREFRAME ANH-1" + "đồng ý", wireframe anh-1.html) · Hàng hoá › Thêm ảnh nhanh (#/hang-hoa/anh), mọi vai trò (kỹ thuật không vào).
   Chống chậm > 20.000 mã / loại: danh sách lấy từng trang 60 dòng ở máy chủ (lọc / nhóm / tìm / xếp số bán làm ở máy chủ), gõ tìm gửi sau 250ms (trả lời cũ bỏ),
   chỉ vẽ dòng đang thấy. Ảnh: kéo thả · Ctrl+V · Chụp · Chọn file → nén trên máy (800px) → hàng đợi tải nền 2 ảnh cùng lúc, lỗi giữ lại (Thử lại);
   mỗi nhóm (hàng / loại) tối đa 3 ảnh; thêm xong tự sang hàng kế (công tắc, nhớ trên máy). Chỉ cập nhật đúng hàng vừa thêm (POS thấy ngay). */
import { ArrowLeft, Camera, ImagePlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { byId, products } from '../data/mock';
import { api } from '../lib/api';
import { catItems, catOf } from '../lib/items';
import { shrink } from '../lib/photo';
import { catItems as scanItems } from '../lib/scanq';
import type { Img, Product } from '../lib/types';
import { vn } from '../lib/variant';
import { usePos } from '../pos/usePos';
import { Combo } from '../ui/Combo';
import { ScanBtn } from '../ui/Scan';
import { group, MAX_IMG, Pic } from './Gallery';

type F = 'no' | 'var' | 'all';
interface Row { id: string; code: string; name: string; cat: string; sold: number; n: number; vs: string[]; miss: string[]; add?: number }
interface Res { rows: Row[]; total: number; more: boolean; left: number; today: number }
interface Job { id: number; pid: string; v: string; f: File; err?: string }
const RH = 56, LS = 'spos.anh.v1';
const cfg0 = (): { cat: string; auto: boolean } => { try { return { cat: '', auto: true, ...JSON.parse(localStorage.getItem(LS) ?? '{}') }; } catch { return { cat: '', auto: true }; } };
let seq = 0;
const get = (id: string) => { try { return byId(id); } catch { return undefined; } }; /* hàng máy khác vừa tạo chưa có trong danh mục máy này: không làm vỡ trang */

export function PicPage() {
  const pos = usePos();
  const [f, setF] = useState<F>('no'), [cfg, setCfg0] = useState(cfg0), [q, setQ] = useState(''), [dq, setDq] = useState('');
  const [res, setRes] = useState<Res | null>(null), [busy, setBusy] = useState(false), [sel, setSel] = useState(0), [grp, setGrp] = useState(''), [tick, bump] = useState(0);
  const [jobs, setJobs] = useState<Job[]>([]), [over, setOver] = useState(false), [top, setTop] = useState(0);
  const qRef = useRef<HTMLInputElement>(null), lst = useRef<HTMLDivElement>(null), fi = useRef<HTMLInputElement>(null), last = useRef(0), going = useRef(new Set<number>());
  const setCfg = (x: Partial<typeof cfg>) => { const n = { ...cfg, ...x }; setCfg0(n); try { localStorage.setItem(LS, JSON.stringify(n)); } catch { /* chế độ riêng tư */ } };
  useEffect(() => { const t = setTimeout(() => setDq(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  /* trang đầu khi đổi lọc / nhóm / chữ tìm; trả lời đến muộn của lệnh cũ bị bỏ */
  const load = async (o: number) => {
    const my = ++last.current; setBusy(true);
    try {
      const r = await api.get<Res>(`catalog/pics/todo?f=${f}&cat=${encodeURIComponent(cfg.cat)}&q=${encodeURIComponent(dq)}&o=${o}`);
      if (my !== last.current) return;
      setRes((x) => (o && x ? { ...r, rows: [...x.rows, ...r.rows] } : r));
      if (!o) { setSel(0); setGrp(''); lst.current?.scrollTo(0, 0); }
    } catch (e) { if (my === last.current) pos.toast('Chưa tải được danh sách: ' + (e as Error).message); } finally { if (my === last.current) setBusy(false); }
  };
  useEffect(() => { void load(0); }, [f, cfg.cat, dq]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = res?.rows ?? [], cur = rows[Math.min(sel, rows.length - 1)], p: Product | undefined = cur ? get(cur.id) : undefined;
  /* cuộn gần cuối → lấy trang kế */
  useEffect(() => { if (res?.more && !busy && (top + 800) / RH > rows.length - 10) void load(rows.length); }, [top, res]); // eslint-disable-line react-hooks/exhaustive-deps
  const move = (d: number) => { if (!rows.length) return; const n = Math.max(0, Math.min(rows.length - 1, sel + d)); setSel(n); setGrp('');
    const el = lst.current; if (el) { const y = n * RH; if (y < el.scrollTop) el.scrollTop = y; else if (y + RH > el.scrollTop + el.clientHeight) el.scrollTop = y + RH - el.clientHeight; } };

  /* hàng đợi tải: 2 ảnh cùng lúc */
  const pend = (pid: string, v: string) => jobs.filter((j) => j.pid === pid && j.v === v && !j.err).length;
  useEffect(() => {
    const nx = jobs.filter((j) => !j.err && !going.current.has(j.id)).slice(0, Math.max(0, 2 - going.current.size));
    for (const j of nx) {
      going.current.add(j.id);
      void (async () => {
        try {
          const fd = new FormData(); fd.append('v', j.v); fd.append('files', await shrink(j.f, 800), j.f.name.replace(/\.\w+$/, '') + '.jpg');
          const imgs = await api.post<Img[]>(`catalog/products/${encodeURIComponent(j.pid)}/imgs`, fd);
          const pp = get(j.pid), was = (pp?.imgs ?? []).length;
          if (pp) pp.imgs = imgs; /* POS / Hàng hoá thấy ảnh mới, không tải lại danh mục */
          setRes((x) => x && { ...x, today: x.today + 1, left: x.left - (was ? 0 : 1), rows: x.rows.map((r) => (r.id === j.pid ? { ...r, add: (r.add ?? 0) + 1, miss: r.miss.filter((k) => k !== j.v) } : r)) });
          setJobs((l) => l.filter((y) => y.id !== j.id));
        } catch (e) { setJobs((l) => l.map((y) => (y.id === j.id ? { ...y, err: (e as Error).message } : y))); }
        finally { going.current.delete(j.id); bump((x) => x + 1); }
      })();
    }
  }, [jobs, tick]);
  useEffect(() => { const w = (e: BeforeUnloadEvent) => { if (jobs.some((j) => !j.err)) e.preventDefault(); }; addEventListener('beforeunload', w); return () => removeEventListener('beforeunload', w); }, [jobs]);

  const add = (fs: File[]) => {
    if (!p || !cur) { pos.toast('Chọn hàng trước'); return; }
    const img = fs.filter((x) => x.type.startsWith('image/'));
    if (!img.length) { pos.toast('Không có ảnh trong phần vừa dán / thả'); return; }
    const room = MAX_IMG - group(p, grp).length - pend(p.id, grp), use = img.slice(0, Math.max(0, room));
    if (!use.length) { pos.toast(`${p.name}${grp ? ' · ' + vn(p, grp) : ''}: đủ ${MAX_IMG} ảnh`); return; }
    setJobs((l) => [...l, ...use.map((x) => ({ id: ++seq, pid: p.id, v: grp, f: x }))]);
    pos.toast(`Đang tải ${use.length} ảnh · ${p.name}${img.length > use.length ? ` · bỏ ${img.length - use.length} ảnh (đủ ${MAX_IMG})` : ''}`);
    if (cfg.auto) move(1);
    setTimeout(() => { qRef.current?.focus(); qRef.current?.select(); });
  };
  const addRef = useRef(add); addRef.current = add;
  useEffect(() => {
    const h = (e: ClipboardEvent) => { if (document.querySelector('[data-modal]')) return; const fs = [...(e.clipboardData?.files ?? [])]; if (fs.length) { e.preventDefault(); addRef.current(fs); } };
    document.addEventListener('paste', h); return () => document.removeEventListener('paste', h);
  }, []);

  const up = jobs.filter((j) => !j.err).length, bad = jobs.filter((j) => j.err), vs = cur && p?.variants ? cur.vs : [];
  const from = Math.max(0, Math.floor(top / RH) - 5), to = Math.min(rows.length, from + 40);
  const pics = p ? group(p, grp) : [];
  return (
    <div className="flex flex-col h-dvh bg-bg" data-testid="anh">
      <header className="flex flex-wrap items-center gap-2 min-h-12 px-2.5 py-1 bg-surface border-b border-line flex-none">
        <a className="btn ghost ib" href="#/hang-hoa" aria-label="Về Hàng hoá"><ArrowLeft /></a>
        <b className="text-[15px] whitespace-nowrap">Thêm ảnh nhanh</b>
        <span className="text-[12px] text-muted" data-testid="anh-cnt">Còn <b className="num text-fg">{(res?.left ?? 0).toLocaleString('vi-VN')}</b> hàng chưa có ảnh{cfg.cat ? ' trong nhóm' : ''} · hôm nay đã thêm <b className="num text-fg">{res?.today ?? 0}</b></span>
        <span className="flex-1" />
        {up > 0 && <span className="tag solid" role="status" data-testid="anh-up">Đang tải {up} ảnh</span>}
        {bad.length > 0 && <button className="btn sm danger" data-testid="anh-retry" title={bad[0].err} onClick={() => setJobs((l) => l.map((j) => (j.err ? { ...j, err: undefined } : j)))}>{bad.length} ảnh lỗi · Thử lại</button>}
        <label className="inline-flex items-center gap-1.5 text-[12.5px] min-h-9 cursor-pointer"><input type="checkbox" data-testid="anh-auto" checked={cfg.auto} onChange={(e) => setCfg({ auto: e.target.checked })} />Thêm xong tự sang hàng kế</label>
      </header>
      <div className="flex-1 min-h-0 grid lg:grid-cols-[380px_minmax(0,1fr)] max-lg:grid-rows-[minmax(0,42%)_minmax(0,1fr)]">
        <section className="flex flex-col min-h-0 min-w-0 border-line lg:border-r max-lg:border-b" aria-label="Danh sách hàng">
          <div className="flex flex-col gap-1.5 p-2 border-b border-line">
            <div className="flex gap-1.5">
              <input ref={qRef} id="pq" className="fld flex-1 min-w-0" autoFocus autoComplete="off" placeholder="Quét mã / gõ tên, mã · ↑↓ Enter" aria-label="Tìm hàng" value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); }
                  else if (e.key === 'Enter') { e.preventDefault(); if (q.trim() !== dq) setDq(q.trim()); qRef.current?.select(); }
                  else if (e.key === 'Escape' && q) { e.preventDefault(); e.stopPropagation(); setQ(''); }
                }} />
              <ScanBtn className="!h-9" target="#pq" items={() => scanItems(products)} />
            </div>
            <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Lọc">
              {([['no', 'Chưa có ảnh'], ['var', 'Loại chưa có ảnh'], ['all', 'Tất cả']] as const).map(([k, t]) => (
                <button key={k} role="radio" aria-checked={f === k} data-testid={'anh-f-' + k} className={`btn sm ${f === k ? 'pri' : ''}`} onClick={() => setF(k)}>{t}</button>))}
            </div>
            <Combo id="anh-cat" label="Nhóm hàng" type="cat" text={(v) => (v ? catOf(v)?.c.name : 'Mọi nhóm hàng')} items={() => [{ v: '', t: 'Mọi nhóm hàng', top: true }, ...catItems()]} value={cfg.cat} onPick={(v) => setCfg({ cat: v })} />
            <span className="text-[11.5px] text-muted" data-testid="anh-total">{busy && !rows.length ? 'Đang tải…' : `${(res?.total ?? 0).toLocaleString('vi-VN')} hàng · bán nhiều 90 ngày lên trước`}</span>
          </div>
          <div ref={lst} className="flex-1 min-h-0 overflow-auto relative" role="listbox" aria-label="Hàng" tabIndex={-1} onScroll={(e) => setTop(e.currentTarget.scrollTop)} data-testid="anh-list">
            <div style={{ height: rows.length * RH }} />
            {rows.slice(from, to).map((r, k) => { const i = from + k, pp = get(r.id), im = pp && group(pp)[0];
              return <button key={r.id} type="button" role="option" aria-selected={i === sel} data-pid={r.id} onClick={() => { setSel(i); setGrp(''); }}
                className={`absolute inset-x-0 grid grid-cols-[44px_minmax(0,1fr)_auto] gap-2 items-center px-2 text-left border-b border-line cursor-pointer ${i === sel ? 'bg-surface-2 outline outline-2 -outline-offset-2 outline-primary' : 'bg-surface hover:bg-surface-2'}`}
                style={{ top: i * RH, height: RH }}>
                <span className="w-11 h-11 rounded border border-dashed border-line grid place-items-center overflow-hidden text-[10px] text-muted">{im ? <Pic im={im} className="w-11 h-11" /> : 'chưa'}</span>
                <span className="min-w-0"><b className="block truncate text-[12.5px]" title={r.name}>{r.name}</b><span className="block truncate text-[11px] text-muted">{r.code} · bán {r.sold} / 90 ngày{r.vs.length ? ` · ${r.vs.length} loại` : ''}</span></span>
                <span className={`tag ${r.add ? 'solid' : ''}`}>{r.add ? `+${r.add}` : `${pp ? (pp.imgs ?? []).length : r.n}/${MAX_IMG}`}</span></button>; })}
            {!rows.length && !busy && <p className="p-3 text-muted text-[12.5px]" data-testid="anh-empty">{dq ? `Không có hàng khớp "${dq}"` : f === 'no' ? 'Mọi hàng đã có ảnh' : 'Không có hàng'}</p>}
          </div>
        </section>
        <section className="min-h-0 min-w-0 overflow-auto p-2.5 flex flex-col gap-2.5" aria-label="Hàng đang chọn"
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add([...e.dataTransfer.files]); }}>
          {!cur || !p ? <p className="text-muted">Chọn hàng ở danh sách.</p> : <>
            <div className="flex flex-wrap items-baseline gap-x-2 min-w-0"><b className="text-[16px] min-w-0 truncate max-w-full" data-testid="anh-name" title={p.name}>{p.name}</b><span className="text-[12px] text-muted">{p.code} · bán {cur.sold} / 90 ngày</span></div>
            {vs.length > 0 && <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Ảnh của">
              {['', ...vs].map((k) => <button key={k} role="radio" aria-checked={grp === k} data-testid={'anh-g-' + (k || 'hang')} className={`btn sm ${grp === k ? 'pri' : ''}`} onClick={() => setGrp(k)}>
                {k ? vn(p, k) : 'Ảnh của hàng'} ({group(p, k).length}/{MAX_IMG}){cur.miss.includes(k) ? ' · thiếu' : ''}</button>)}</div>}
            <div className="grid grid-cols-3 gap-2 max-w-[420px]" data-testid="anh-pics">{[0, 1, 2].map((i) => <div key={i} className="aspect-square rounded-lg border border-line grid place-items-center overflow-hidden relative text-[11px] text-muted bg-surface">
              {pics[i] ? <><Pic im={pics[i]} className="w-full h-full" alt={`${p.name} ảnh ${i + 1}`} />{i === 0 && <span className="tag solid absolute left-1 top-1">chính</span>}</>
                : i < pics.length + pend(p.id, grp) ? 'đang tải' : `ô ${i + 1}`}</div>)}</div>
            <div className={`rounded-xl border-2 border-dashed p-4 flex flex-col items-center gap-2 text-center ${over ? 'border-primary bg-primary/5' : 'border-line'}`} data-testid="anh-drop">
              <b className="flex items-center gap-1.5"><ImagePlus className="size-5" />Kéo ảnh vào đây · Ctrl+V dán</b>
              <div className="flex flex-wrap justify-center gap-2">
                <button className="btn pri" id="anh-cam" onClick={() => { fi.current?.setAttribute('capture', 'environment'); fi.current?.click(); }}><Camera />Chụp ảnh</button>
                <button className="btn" id="anh-pick" onClick={() => { fi.current?.removeAttribute('capture'); fi.current?.click(); }}>Chọn file</button>
              </div>
              <span className="text-[11.5px] text-muted">Còn {Math.max(0, MAX_IMG - pics.length - pend(p.id, grp))} chỗ · ảnh nén trên máy, tải nền · xoá / đổi ảnh chính ở hồ sơ hàng</span>
              <input ref={fi} id="anh-file" type="file" accept="image/*" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) add(fs); }} />
            </div>
            <div className="flex gap-2"><button className="btn sm" onClick={() => move(-1)}>↑ Hàng trước</button><button className="btn sm" data-testid="anh-next" onClick={() => move(1)}>Hàng kế ↓</button></div>
          </>}
        </section>
      </div>
    </div>
  );
}
