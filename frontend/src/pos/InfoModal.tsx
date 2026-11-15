import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addImgs, group, MAX_IMG, Pic, Viewer } from '../items/Gallery';
import { inCombos, isVirt, kidTxt } from '../lib/combo';
import { CbIn } from '../items/ComboBox';
import { barsOf, noOf } from '../lib/bars';
import { useEffect, useRef, useState } from 'react';
import { byId, settings, store } from '../data/mock';
import { adjStock, GRA, lowV, pathOf } from '../lib/items';
import { baseOf, calc, costOf, floorOf, fmt, gpOf, groupOf, groupPrice, lastOf, ovOf, quoteOf, skuOf, specV, tiersOf, unitsOf } from '../lib/pricing';
import { norm } from '../lib/search';
import type { Product } from '../lib/types';
import { attrs, combos, natural, specHit, vn, vparts } from '../lib/variant';
import { Modal } from '../ui/Modal';
import { cf } from '../lib/cc';
import { usePos } from './usePos';
import { lab } from '../lib/attr';
import { specToks } from '../lib/attr';
import { fmtSz, szOf } from '../lib/size';
import { khuonOf } from '../lib/items';
import { GdLine } from '../items/KeBox';

/* P15 + P16 (DUYỆT WIREFRAME POS bán hàng, vòng 4): MỘT hộp thông tin hàng, 3 cột LOẠI | THÔNG TIN | CHI TIẾT (hàng một loại: 2 cột).
   Lát P (DUYỆT WIREFRAME Bán hàng · Lát P): D1 lọc ở đầu hộp trải cột 1 + 2 (ô lọc + "chỉ còn hàng", mỗi thuộc tính 1 dòng chip cuộn ngang, tối đa 3 dòng);
   P-4 cột 3 = ảnh to ~240px + ‹ › + 3 ảnh nhỏ (loại có cờ ảnh riêng ghi "ảnh riêng") + chi tiết, chạy từ đỉnh xuống đáy.
   Chủ / Người nhà sửa ngay tại ô: Giá lẻ · Tồn (đếm thực → lý do một chạm → phiếu điều chỉnh) · Tối thiểu · Kệ; Enter hoặc rời ô = lưu ô đó, hoàn tác 10 giây.
   Nhân viên ngoài: cùng hộp, chỉ xem, không thấy vốn. Ghi máy chủ: sửa hàng đi đường danh mục (lib/sync), sửa tồn là phiếu điều chỉnh (adjStock).
   Giá nhóm tính theo % giá lẻ nên chỉ xem ở đây (đổi % ở Hàng hoá) */
const ADJR = ['Đếm lại thực tế', 'Hư hỏng', 'Mất / thất lạc', 'Nhập thiếu chứng từ', 'Khác'];
const ilog: string[] = []; /* nhật ký sửa nhanh trong phiên (nhật ký đầy đủ ở máy chủ) */
const now = () => new Date().toTimeString().slice(0, 5);
const WHO = { chu: 'Chủ', nha: 'Người nhà', nv: 'Nhân viên' } as const;

/* ô sửa tại chỗ: trông như chữ (gạch chân mờ + ✎), rê / bấm mới hiện khung; Enter / rời ô = lưu; Esc trả giá trị cũ (chưa đổi thì Esc đóng hộp) */
function Ed({ id, v, w, label, ph, ro, big, onSave }: { id: string; v: string; w: number; label: string; ph?: string; ro: boolean; big?: boolean; onSave: (s: string, el: HTMLInputElement) => void }) {
  if (ro) return <b className={`num ${big ? 'text-[24px]' : ''}`}>{v || ph || '—'}</b>;
  return (
    <span className="inline-flex items-baseline">
      <input id={id} defaultValue={v} placeholder={ph ?? '—'} aria-label={label} autoComplete="off" style={{ width: w + 'ch' }}
        className={`ie num ${big ? 'text-[24px] font-extrabold h-9' : 'font-bold h-[26px]'}`} onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); if (e.currentTarget.value !== v) onSave(e.currentTarget.value, e.currentTarget); }
          else if (e.key === 'Escape' && e.currentTarget.value !== v) { e.preventDefault(); e.stopPropagation(); e.currentTarget.value = v; }
        }}
        onBlur={(e) => { if (e.target.value !== v) onSave(e.target.value, e.target); }} />
      <span aria-hidden className="text-[11px] text-muted">✎</span>
    </span>
  );
}

export function InfoModal({ pid, vid0, focus, q0, onClose, onAdd }: { pid: string; vid0?: string | null; focus?: 'stock'; q0?: string; onClose: () => void; onAdd: (p: Product, vid: string | null) => void }) {
  const pos = usePos(), p = byId(pid), g = groupOf(pos.bill), ro = !pos.canCost || isVirt(p) || !!p.svc /* HH-5a: bộ bán kèm · HH-5b dịch vụ: không có tồn riêng */, A = attrs(p);
  const [q, setQ] = useState(q0 ?? ''), [lf, setLf] = useState<string[]>([]), [inst, setInst] = useState(false), [more, setMore] = useState(false), [img, setImg] = useState(0), [view, setView] = useState(-1), [, setTick] = useState(0), fin = useRef<HTMLInputElement>(null);
  const [adj, setAdj] = useState<{ from: number; to: number } | null>(null);
  const [ver, setVer] = useState(0); /* hoàn tác đổi dữ liệu ngoài ô → vẽ lại ô */
  const [, force] = useState(0);
  const re = () => force((x) => x + 1);
  const sku = p.variants ? natural(Object.keys(p.variants.stock)) : [];
  const hit = (k: string) => specToks(q)
    .every((t) => specHit(p, k, t) || (/[^\d.]/.test(t) && norm(vn(p, k) + ' ' + skuOf(p, k)).includes(t))) && vparts(k).every((v, i) => !lf[i] || lf[i] === v) && (!inst || (p.variants!.stock[k] ?? 0) > 0);
  const hits = sku.filter(hit), miss = !ro && !inst && (q.trim() || lf.some(Boolean)) ? combos(p).filter((k) => p.variants!.stock[k] === undefined && hit(k)) : [];
  const [vid, setVid] = useState<string | null>(() => (p.variants ? vid0 ?? (hits[0] ?? sku[0] ?? null) : null));
  const k = vid ?? '', name = p.name + (vid ? ' ' + vn(p, vid) : '');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector<HTMLInputElement>(focus === 'stock' ? '#if-s' : p.variants ? '#if-q' : '#if-p')?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (adj) box.current?.querySelector<HTMLButtonElement>('#if-adj-0')?.focus(); }, [adj]);
  useEffect(() => { if (p.variants && hits.length && !hits.includes(vid!)) setVid(hits[0]); }, [q, lf, inst]); // eslint-disable-line react-hooks/exhaustive-deps
  const vmin = vid ? p.variants!.min?.[vid] : p.min;

  type F = 'p' | 'm' | 'k';
  const get = (f: F) => (f === 'p' ? baseOf(p, vid) : f === 'm' ? vmin : p.shelf);
  const put = (f: F, x: number | string | null | undefined) => {
    if (f === 'p') { if (vid) p.variants!.price[vid] = x as number; else p.base = x as number; }
    else if (f === 'm') { if (vid) { const m = (p.variants!.min ??= {}); if (x == null) delete m[vid]; else m[vid] = x as number; } else p.min = (x as number) ?? 0; }
    else p.shelf = (x as string) || undefined;
  };
  const save = (f: F) => (s: string, el: HTMLInputElement) => {
    const old = get(f), x = f === 'k' ? s.trim() : s.trim() === '' ? null : +s.replace(/\D/g, '');
    if (f === 'p' && !(x as number > 0)) { el.value = old ? fmt(old as number) : ''; pos.toast('Giá lẻ phải lớn hơn 0'); return; }
    const nm = { p: 'giá lẻ', m: 'tối thiểu', k: 'kệ' }[f], tx = (y: unknown) => (y == null || y === '' ? (f === 'm' ? 'mức chung' : '—') : f === 'p' ? fmt(y as number) + 'đ' : String(y));
    if ((old ?? '') === (x ?? '')) return;
    put(f, x); if (f === 'p') el.value = fmt(x as number);
    const msg = `${name}: ${nm} ${tx(old)} → ${tx(x)}`; ilog.push(now() + ' · ' + msg); re();
    pos.toast('Đã lưu ' + msg, { label: 'Hoàn tác', ms: 10000, fn: () => { put(f, old); ilog.push(now() + ' · hoàn tác ' + nm + ' ' + name); setVer((v) => v + 1); } });
  };
  const s0 = vid ? p.variants!.stock[vid] ?? 0 : p.stock;
  const saveStock = (s: string, el: HTMLInputElement) => {
    const x = parseFloat(s.replace(',', '.'));
    if (!(x >= 0) || x === s0) { el.value = String(s0); return; }
    setAdj({ from: s0, to: x });
  };
  const doAdj = (why: string) => {
    const a = adj!, no = adjStock([{ pid, vid, v: a.to }], `${why} (sửa nhanh trên POS)`, WHO[pos.role] + ' · ' + store.user);
    const msg = `${name}: phiếu ${no} tồn ${a.from} → ${a.to} (${a.to > a.from ? '+' : ''}${Math.round((a.to - a.from) * 1000) / 1000}, ${why})`;
    ilog.push(now() + ' · ' + msg); setAdj(null); setVer((v) => v + 1);
    pos.toast('Đã lưu ' + msg, { label: 'Hoàn tác', ms: 10000, fn: () => { adjStock([{ pid, vid, v: a.from }], `Hoàn tác ${no}`, WHO[pos.role] + ' · ' + store.user); ilog.push(now() + ' · huỷ ' + no); setVer((v) => v + 1); } });
  };
  const addKind = (key: string) => { p.variants!.stock[key] = 0; ilog.push(now() + ' · khai loại ' + p.name + ' ' + vn(p, key)); setVid(key); setQ(''); setLf([]); pos.toast(`Đã khai ${p.name} ${vn(p, key)} · tồn 0${p.variants!.price[key] ? '' : ', gõ giá lẻ'}`); setTimeout(() => box.current?.querySelector<HTMLInputElement>('#if-p')?.focus(), 30); };
  const nav = (e: React.KeyboardEvent) => {
    if (!/^Arrow(Up|Down)$/.test(e.key) || !hits.length) return;
    e.preventDefault(); const i = hits.indexOf(vid!); setAdj(null); setVid(hits[(i + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length]);
  };

  const pr = baseOf(p, vid), u = p.units[0].n, lo = vid ? lowV(p, vid) : !!p.min && p.stock < p.min;
  const c = costOf(p, vid), sell = groupPrice(p, vid, 'Lẻ', 1).price;
  const nts = [pos.bill.cust].flatMap((x) => x.notes.filter((n) => n.pid === pid).map((n) => `⚑ ${x.name}: "${n.text}"`));
  const kv = (a: string, b: React.ReactNode) => <><div className="text-muted">{a}</div><div className="min-w-0 [overflow-wrap:anywhere]">{b}</div></>;

  const scr = (e: React.MouseEvent, d: number) => { const x = (e.currentTarget.parentElement as HTMLElement).querySelector('[data-scr]'); if (x) x.scrollLeft += d * 220; };
  const chipRows = A.map((a, i) => ({ a, i, vs: natural(a.values.filter((v) => sku.some((x) => vparts(x)[i] === v))) }));
  const filt = p.variants && (
    <div className="ifl min-w-0 rounded-lg border border-line bg-surface-2 p-1.5" data-testid="if-flt">
      <div className="flex items-center gap-2">
        <input id="if-q" className="fld !h-8 flex-1 min-w-0" data-testid="if-q" autoComplete="off" placeholder="Lọc loại: 21 1.8 … (↑↓ đổi loại)" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={nav} />
        <label className="inline-flex items-center gap-1 text-[12px] whitespace-nowrap"><input type="checkbox" id="if-inst" checked={inst} onChange={(e) => setInst(e.target.checked)} /> chỉ còn hàng</label>
      </div>
      {(more ? chipRows : chipRows.slice(0, 3)).map(({ a, i, vs }) => (
        <div key={a.key} className="flex items-center gap-1 mt-1 min-w-0" data-testid="if-chips">
          <span className="text-[11px] text-muted w-24 max-sm:w-14 flex-none truncate">{a.label}</span>
          <button className="btn ghost ib sm flex-none" tabIndex={-1} aria-label="Cuộn trái" onClick={(e) => scr(e, -1)}><ChevronLeft /></button>
          <div className="flex gap-1 flex-nowrap overflow-x-auto flex-1 min-w-0 [scrollbar-width:none]" data-scr>
            {['', ...vs].map((v) => <button key={v || '*'} className={`btn sm !h-6 !px-2 flex-none ${(lf[i] ?? '') === v ? 'pri' : ''}`} aria-pressed={(lf[i] ?? '') === v} onClick={() => { const n = [...lf]; n[i] = n[i] === v ? '' : v; setLf(n); }}>{v ? lab(a, v) : 'Tất cả'}</button>)}
          </div>
          <button className="btn ghost ib sm flex-none" tabIndex={-1} aria-label="Cuộn phải" onClick={(e) => scr(e, 1)}><ChevronRight /></button>
        </div>
      ))}
      {chipRows.length > 3 && <button className="btn ghost sm mt-1" onClick={() => setMore(!more)}>{more ? '− Thu lọc' : `+ Lọc thêm (${chipRows.length - 3})`}</button>}
    </div>
  );
  const list = p.variants && (
    <div className="ilc min-w-0 flex flex-col gap-1 lg:border-r lg:border-line lg:pr-3" data-testid="if-list-col">
      <b className="text-[11px] text-muted tracking-wide">LOẠI</b>
      <div className="flex flex-col overflow-auto max-h-[52vh] max-lg:max-h-[24dvh] border-t border-line" role="listbox" aria-label="Các loại" data-testid="if-list">
        {hits.map((x) => (
          <button key={x} role="option" aria-selected={x === vid} onClick={() => { setAdj(null); setVid(x); }}
            className={`flex items-center gap-2 px-2 py-1.5 border-b border-line text-left cursor-pointer ${x === vid ? 'bg-primary/12 font-semibold' : 'hover:bg-surface-2'}`}>
            <b className="flex-1">{vn(p, x)}</b><span className="num text-[11.5px] text-muted">{fmt(groupPrice(p, x, g, 1).price)} · tồn {p.variants!.stock[x]}{lowV(p, x) ? ' ▼' : ''}</span>
          </button>
        ))}
        {miss.map((x) => (
          <button key={x} className="flex items-center gap-2 px-2 py-1.5 border-b border-dashed border-line text-left cursor-pointer hover:bg-surface-2" onClick={() => addKind(x)}>
            <span className="flex-1">{vn(p, x)} <span className="text-[11px] text-muted">chưa khai</span></span><b className="text-[11.5px]">＋ Khai loại này</b>
          </button>
        ))}
        {!hits.length && !miss.length && <span className="text-muted text-[12px] p-2">Không có loại khớp "{q}"</span>}
      </div>
      <span className="text-[11px] text-muted">{hits.length} / {sku.length} loại · ▼ dưới tối thiểu</span>
    </div>
  );

  const mid = (
    <div className="imc min-w-0 flex flex-col gap-2" data-testid="if-card" key={k + ver}>
      <b className="text-[11px] text-muted tracking-wide">{vid ? vn(p, vid) : 'THÔNG TIN'}</b>
      <div className="flex gap-3 items-start">
        <div className="min-w-0">
          <span className="text-[11px] text-muted">GIÁ LẺ</span>
          <div className="flex items-baseline gap-1"><Ed id="if-p" big ro={ro} label={'Giá lẻ ' + name} w={9} v={pr ? fmt(pr) : ''} ph="chưa có giá" onSave={save('p')} /><span className="text-[11px] text-muted">đ/{u}</span></div>
          {(() => { const gs = GRA().slice(1).filter((x) => gpOf(p, vid, x) != null); /* HM-1C2: chỉ nhóm hàng có bán (không lấy giá lẻ điền vào nhóm không bán) */
            return gs.length ? <div className="text-[11.5px] text-muted num" data-testid="if-gp">{gs.map((x) => `${x} ${pr ? fmt(groupPrice(p, vid, x, 1).price) : '—'}${x === g ? ' ◀' : ''}`).join(' · ')}</div> : null; })()}
          {pos.canCost && <GdLine p={p} vid={vid} pos />}{/* POS-2 C6: ngày đổi giá bán + Lịch sử giá (Chủ / Người nhà: máy chủ chỉ gửi mốc cho hai vai trò này) */}
        </div>
      </div>
      {unitsOf(p, vid).length > 1 && (
        <table className="w-full text-[12px] num" data-testid="if-units">
          <thead><tr className="text-muted"><th className="text-left font-medium">Giá theo đơn vị</th>{GRA().map((x) => <th key={x} className="text-right font-medium">{x}</th>)}</tr></thead>
          <tbody>{unitsOf(p, vid).map((un) => (
            <tr key={un.n} className="border-t border-line"><td>{un.n}{un.f > 1 ? ` (${un.f})` : ''}</td>
              {GRA().map((x) => <td key={x} className="text-right">{pr ? fmt(calc({ pid, vid, unit: un.n, qty: 1, override: null }, x).unitPrice) : '—'}</td>)}</tr>
          ))}</tbody>
        </table>
      )}
      <div className="border-t border-line pt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-[12.5px]">
        <span className="text-[11px] text-muted">TỒN</span><Ed id="if-s" ro={ro} label={'Tồn đếm thực ' + name} w={6} v={String(s0)} onSave={saveStock} />{u}
        {s0 <= 0 ? <span className="tag warn">{settings.allowNegative ? 'đang bán âm' : 'hết'}</span> : lo && <span className="tag bad">sắp hết</span>}
        <span>· tối thiểu</span><Ed id="if-m" ro={ro} label={'Tối thiểu ' + name} w={5} v={vmin != null && (vid ? true : vmin > 0) ? String(vmin) : ''} ph={vid && p.min ? 'chung ' + p.min : '—'} onSave={save('m')} />
        <span>· kệ</span><Ed id="if-k" ro={ro} label={'Kệ ' + name} w={Math.max(7, (p.shelf ?? '').length + 2)} v={p.shelf ?? ''} ph="chưa có" onSave={save('k')} />
      </div>
      {p.cb && <div className="border-t border-line pt-2 text-[12.5px]" data-testid="if-kids"><span className="text-[11px] text-muted">COMBO · {p.cb.pack ? 'ĐÓNG SẴN' : 'BÁN KÈM'}</span>
        {p.cb.items.map((k, i) => <div key={i} className="truncate">· {kidTxt(k)}</div>)}</div>}
      {!p.cb && inCombos(p.id).length > 0 && <div className="border-t border-line pt-2" data-testid="if-cbin"><span className="text-[11px] text-muted">THUỘC COMBO</span><CbIn pid={p.id} /></div>}
      {adj && (
        <div className="alert warn !block" data-testid="if-adj">
          <b>Tồn {adj.from} → {adj.to}</b> ({adj.to > adj.from ? '+' : ''}{Math.round((adj.to - adj.from) * 1000) / 1000}) · chọn lý do để lập phiếu điều chỉnh:
          <div className="flex flex-wrap gap-1 mt-1.5">
            {ADJR.map((r, i) => <button key={r} id={'if-adj-' + i} className="btn sm" onClick={() => doAdj(r)}>{r}</button>)}
            <button className="btn ghost sm" onClick={() => { setAdj(null); setVer((v) => v + 1); }}>Huỷ</button>
          </div>
        </div>
      )}
      {(pos.canCost || pos.costOn) && (
        <div className="border-t border-line pt-2 text-[12.5px] num" data-testid="if-cost">
          <span className="text-[11px] text-muted">VỐN</span> <b>{pos.costTxt(p, vid)}</b>{pos.canCost && <><span className="text-[11px] text-muted"> (Alt+V {pos.ccNum ? 'xem chữ' : 'xem số'})</span> · lãi {sell ? Math.round(((sell - c) * 100) / sell) : 0}%<br />
          <span className="text-[11.5px] text-muted">nhập gần nhất {cf(lastOf(p, vid))} ({p.lastAt} · {p.lastNcc}) · NCC báo {cf(quoteOf(p, vid))} ({p.quoteNcc})</span></>}
        </div>
      )}
      <div className="text-[11.5px] text-muted">BH {p.warranty.toLowerCase()}{!ro && ' · Alt+E sửa giá · Tab sang ô kế'}</div>
      {nts.length > 0 && <div className="alert warn !block text-[12px]">{nts.map((t) => <div key={t}>{t}</div>)}</div>}
      {!ro && ilog.length > 0 && <div className="rounded-lg border border-line bg-surface-2 p-2 text-[11.5px]" data-testid="if-log"><b>Nhật ký sửa (phiên này)</b>{ilog.slice(-5).reverse().map((t, i) => <div key={i}>{t}</div>)}</div>}
    </div>
  );

  const det = (
    <div className="id min-w-0 flex flex-col gap-2 text-[12.5px] lg:border-l lg:border-line lg:pl-3">
      {/* P-4 + HH-7: ảnh to (800px) + ‹ › + ảnh nhỏ · loại có ảnh riêng dùng ảnh loại, không thì ảnh hàng · bấm ảnh to = xem lớn · chưa có ảnh: một dòng */}
      {(() => {
        const gv = vid && ovOf(p, vid)?.img ? vid : '', own = gv && group(p, gv).length, ims = own ? group(p, gv) : group(p), j = Math.min(img, ims.length - 1);
        /* HH-7: mọi vai trò thêm ảnh ngay ở đây (nhân viên không vào Hàng hoá) · loại có cờ ảnh riêng → ảnh của loại · xoá: Chủ / Người nhà ở hồ sơ hàng */
        const addB = group(p, gv).length < MAX_IMG && <><input ref={fin} type="file" accept="image/*" multiple hidden data-testid="if-file" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = '';
            void addImgs(p, f, gv).then((m) => { pos.toast(m); setImg(0); setTick((x) => x + 1); }, (er) => pos.toast('Chưa lưu được ảnh: ' + (er as Error).message)); }} />
          <button className="btn sm" id="if-add" onClick={() => fin.current?.click()} title="Chọn ảnh / chụp ảnh">+ Ảnh{gv ? ' loại ' + vn(p, gv) : ''}</button></>;
        if (!ims.length) return <div className="flex items-center gap-2 text-[11.5px] text-muted" data-testid="if-gal">Chưa có ảnh {addB}</div>;
        return <div data-testid="if-gal">
          <div className="flex items-center gap-1">
            <button className="btn ghost ib sm" aria-label="Ảnh trước" disabled={ims.length < 2} onClick={() => setImg((j + ims.length - 1) % ims.length)}><ChevronLeft /></button>
            <button className="w-[240px] max-w-full h-[200px] max-sm:h-[160px] rounded-md border border-line overflow-hidden cursor-pointer" data-testid="if-img" id="if-big" aria-label={`Ảnh ${j + 1}/${ims.length}: bấm xem lớn`} onClick={() => setView(j)}>
              <Pic im={ims[j]} s={800} className="w-full h-full !object-contain" alt={p.name} /></button>
            <button className="btn ghost ib sm" aria-label="Ảnh sau" disabled={ims.length < 2} onClick={() => setImg((j + 1) % ims.length)}><ChevronRight /></button>
          </div>
          {ims.length > 1 && <div className="flex gap-1 mt-1 pl-8">{ims.map((x, k) => <button key={x.k} className={`size-12 rounded overflow-hidden border cursor-pointer ${k === j ? 'border-2 border-primary' : 'border-line'}`} aria-label={'Ảnh ' + (k + 1)} onClick={() => setImg(k)}><Pic im={x} className="w-full h-full" /></button>)}</div>}
          <div className="flex items-center gap-2 text-[11px] text-muted mt-0.5">{own ? 'ảnh riêng ' + vn(p, gv) : vid ? 'ảnh của hàng' : ''}{addB}</div>
          {view >= 0 && <Viewer p={p} v={own ? vid! : ''} at={view} onClose={() => setView(-1)} />}
        </div>;
      })()}
      <b className="text-[11px] text-muted tracking-wide">CHI TIẾT</b>
      <div className="grid grid-cols-[104px_minmax(0,1fr)] gap-x-2 gap-y-1">
        {kv('Tên chuẩn', <b>{p.name}</b>)}{kv('Tên phụ nội bộ', p.alias || '—')}{kv('Thông số', specV(p, vid) || '—')}{szOf(p, vid)?.length ? kv('Kích thước', <span className="num" data-testid="if-sz">{fmtSz(szOf(p, vid))}{khuonOf(p.cat).k ? ` ${khuonOf(p.cat).k!.u} (${khuonOf(p.cat).k!.k.join(' × ')})` : ''} <span className="text-muted">· không in</span></span>) : null}{kv('Nhóm hàng', pathOf(p.cat) || '—')}
        {kv('Thương hiệu', p.brand || '—')}{kv('Mã SP', <b className="num">{vid ? skuOf(p, vid) : p.code}</b>)}{kv('Mã số', <span className="num" data-testid="if-no">{noOf(p, vid) || '—'}</span>)}{kv('Mã vạch', <span className="num" data-testid="if-bars">{barsOf(p, vid).map((b) => b.c + (b.u !== p.units[0].n ? ` (1 ${b.u})` : '')).join(' · ') || '—'}</span>)}
        {kv('Bậc thang', (() => { /* Hồ sơ v3: bậc của nhóm giá đang chọn, theo từng đơn vị */
          const by = tiersOf(p, vid)[g] ?? {}, ls = Object.entries(by).flatMap(([un, xs]) => xs.map((t) => <div key={un + t.min}>{g} · từ {t.min} {un}: {t.t === '%' ? `giảm ${t.v}%` : `${fmt(t.v)}đ / ${un}`}</div>));
          return ls.length ? <>{ls}{ovOf(p, vid)?.tiers ? <div className="text-muted">riêng loại này</div> : null}</> : `nhóm ${g}: không có`;
        })())}
        {pos.canCost && kv('Giá sàn', <span className="num">{fmt(floorOf(p, vid))}đ / {u}</span>)}
        {p.variants && kv('Loại', `${sku.length} loại có mã / ${combos(p).length} tổ hợp`)}
      </div>
    </div>
  );

  return (
    <Modal size={p.variants ? 'xl' : 'lg'} title={p.name + (p.variants ? ` · ${sku.length} loại` : '')} onClose={onClose}
      footer={<>{pos.canCost && <a className="btn" data-testid="if-tem" href={`#/hang-hoa?tem=${encodeURIComponent(p.id + (vid ? ':' + vid : ''))}`} onClick={onClose} title="H2: in tem SP / tem kệ cho hàng này (mở Hàng hoá; Chủ / Người nhà)">🏷 In tem</a>}
        <button className="btn pri xl" onClick={() => { onClose(); onAdd(p, vid); }}>THÊM VÀO GIỎ{vid ? ' · ' + vn(p, vid) : ''}</button></>}>
      <div ref={box} data-testid="if-cols" className={`grid gap-x-4 gap-y-2 items-start ${p.variants ? 'ifx' : 'md:grid-cols-2'}`}
        onKeyDown={(e) => { if (e.altKey && e.key.toLowerCase() === 'e') { const f = box.current?.querySelector<HTMLInputElement>('#if-p'); if (f) { e.preventDefault(); f.focus(); } } }}>
        {filt}{list}{mid}{det}
      </div>
    </Modal>
  );
}
