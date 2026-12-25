import { Keyboard, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { byId } from '../data/mock';
import { calc, fmt, groupOf, groupPrice, holdOf, stockOf } from '../lib/pricing';
import { dmOf, rlOf } from '../lib/rl';
import { needMix } from '../lib/combo';
import { anchors, baseUnit, famOf, FAMN, FAMW, canW, parseQty, pourOpen, pourSize, pourVids, qtyTxt, wholeChip } from '../lib/small';
import { vkeys, vnE } from '../lib/items';
import { setsOf } from '../lib/kmset';
import { usePos } from './usePos';

/* UOM-13/16 khung chọn lượng cạnh ô hàng (◔ hoặc Alt+M): mốc của hàng = nút nhanh kèm giá · "Lượng khác": ô số + nút đơn vị + bàn phím số,
   giá hiện ngay khi gõ · chọn là vào giỏ (mỗi lượng một dòng, UOM-15). VAR-10: hàng sơn chọn màu trước, đong từ lon đang khui */
const PAD = 'spos.amtpad.v1';
export function AmtPop({ pid, at, pre, inp: toIn, onClose }: { pid: string; at?: DOMRect; pre?: string; inp?: boolean /* RLN-2: "Khác…" → con trỏ ở ô gõ lượng */; onClose: () => void }) {
  const pos = usePos(), p = byId(pid), g = groupOf(pos.bill), fam = famOf(p)!, un = FAMN[fam];
  /* LN-1: hàng nhiều loại (không đong) — chọn loại, mặc định loại còn hàng */
  const vk = p.variants && !p.pour ? vkeys(p).filter((k) => (p.variants!.price[k] ?? 0) > 0) : [];
  const vs = p.pour ? pourVids(p) : vk, box = useRef<HTMLDivElement>(null), inp = useRef<HTMLInputElement>(null);
  const [vid, setVid] = useState(vk.find((k) => (p.variants!.stock[k] ?? 0) > 0) ?? vs[0] ?? null);
  const [unit, setUnit] = useState(FAMW[fam][1]);
  const [txt, setTxt] = useState(pre ?? '');
  const [pad, setPad0] = useState(() => { try { const v = localStorage.getItem(PAD); if (v) return v === '1'; } catch { /* riêng tư */ } return matchMedia('(pointer:coarse)').matches || innerWidth <= 640; });
  const setPad = (v: boolean) => { setPad0(v); try { localStorage.setItem(PAD, v ? '1' : '0'); } catch { /* riêng tư */ } };
  const [pt, setPt] = useState<{ left?: number; top?: number }>({});
  const line = (qty: number) => (p.pour && vid ? { pid, vid, unit: p.units[0].n, qty, override: null, pour: { size: pourSize(p, vid) } } : { pid, vid: vk.length ? vid : null, unit: p.units[0].n, qty, override: null });
  const perUnit = p.pour && vid ? groupPrice(p, vid, g, 1).price / pourSize(p, vid) : groupPrice(p, vk.length ? vid : null, g, 1).price;
  const qs = [...anchors(p).map((a) => qtyTxt(baseUnit(p), a.at)), '1 ' + un];
  /* ô chỉ gõ số → ghép với nút đơn vị đang chọn; gõ kèm chữ (150g, 3 xị) thì dùng luôn chữ đó */
  const full = /[a-zà-ỹ½]/i.test(txt) ? txt.trim() : txt.trim() ? `${txt.trim()} ${unit}` : '';
  const x = full ? parseQty(p, full) : null;
  const prev = !x ? null : x.err !== undefined ? <span className="text-danger">{x.err}</span> : !(x.qty > 0) ? null : (() => {
    const r = calc({ ...line(x.qty), as: x.as ?? full }, g), m = / · theo giá (.+?)( · |$)/.exec(r.rule);
    return <><b className="num text-fg">{x.as ?? full} = {fmt(r.total)}đ</b>{m ? ` · theo giá ${m[1]}` : /lượng nhỏ/.test(r.rule) ? '' : ' · giá thường'}</>;
  })();
  const add = (s: string) => { if (s && pos.addSmall(pid, s, vid)) onClose(); };
  /* RL-1 W4: nguồn có cỡ ra lẻ → phần "Có sẵn" (phím 1–9) trên phần đong / cân tại chỗ; gõ lượng trùng một cỡ → tô sáng, Enter lấy cỡ sẵn, Alt+Enter đong (L5) */
  const rz = rlOf(p).filter((z) => !vk.length || (z.cb?.rlv || null) === vid).sort((a, b) => dmOf(a) - dmOf(b));
  const big = !p.pour && !p.nopos ? [...p.units].sort((a, b) => b.f - a.f).find((u) => u.f > 1) : undefined; /* RLN-1 C3: mục NGUYÊN cho mọi hàng bán lẻ */
  const hl = x && x.err === undefined ? rz.findIndex((z) => Math.abs(dmOf(z) - x.qty) < 1e-9) : -1;
  const take = (i: number) => { const z = rz[i]; if (!z) return; pos.addLine(z.id, null, z.units[0].n, 1); onClose(); };
  const hold = holdOf(pid, vk.length ? vid : null), left = stockOf(p, vk.length ? vid : null) - hold;
  const q3 = (n: number) => String(Math.round(n * 1000) / 1000).replace('.', ',');
  /* RLN-1 C3: dòng tồn luôn hiện — "Còn 3 bao · 12,5 kg lẻ" (có đơn vị lớn) / "Còn 41 lít" */
  const wh = big && left > 0 ? Math.floor(left / big.f + 1e-9) : 0, lft = `Còn ${wh ? `${wh} ${big!.n} · ${q3(left - wh * big!.f)} ${un} lẻ` : `${q3(left)} ${un}`}${hold > 0 ? ` · ${q3(hold)} ${un} đang giữ (ra lẻ / trả NCC)` : ''}`;
  /* RLN-1 C6: đong / cân đúng lượng một cỡ có sẵn mà rẻ hơn cỡ đó → nhắc (không chặn) */
  const warn = rz.map((z) => { const q = dmOf(z), s = qtyTxt(baseUnit(p), q), r = parseQty(p, s);
    const d = r.err === undefined ? groupPrice(z, null, g, 1).price - calc({ ...line(r.qty), as: r.as ?? null }, g).total : 0;
    return d > 0 ? `${fam === 'kg' ? 'Cân' : 'Đong'} ${s} rẻ hơn ${z.cb?.rln || z.name} ${fmt(d)}đ` : ''; }).find(Boolean);

  useLayoutEffect(() => {
    if (!at || innerWidth <= 640 || !box.current) { setPt({}); return; }
    const h = box.current.offsetHeight;
    setPt({ left: Math.max(8, Math.min(at.left, innerWidth - 308)), top: Math.max(8, Math.min(at.bottom + 4, innerHeight - h - 8)) });
  }, [at, pad, vid]);
  useEffect(() => { (box.current?.querySelector<HTMLElement>(pre || toIn ? '#amt-in' : '[data-one]') ?? box.current?.querySelector<HTMLElement>('[data-q]'))?.focus(); }, [pre]); /* RLN-1 C3: con trỏ đứng sẵn ở 1 đơn vị gốc (Enter Enter = 1 kg) */
  useEffect(() => {
    const out = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node) && (e.target as Element).isConnected && !(e.target as Element).closest('[data-amt]')) onClose(); };
    document.addEventListener('mousedown', out);
    return () => document.removeEventListener('mousedown', out);
  }, [onClose]);
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (rz.length && /^[1-9]$/.test(e.key) && !(e.target as HTMLElement).matches('input') && !e.altKey && !e.ctrlKey) { e.preventDefault(); take(+e.key - 1); return; }
    if (!/^Arrow(Up|Down)$/.test(e.key)) return;
    const els = [...box.current!.querySelectorAll<HTMLElement>('[data-q]:not(:disabled),#amt-in')], i = els.indexOf(document.activeElement as HTMLElement);
    e.preventDefault(); els[(i + (e.key === 'ArrowDown' ? 1 : els.length - 1)) % els.length].focus();
  };

  return (
    <div ref={box} role="dialog" aria-label={`Chọn lượng ${p.name}`} data-testid="amt-pop" onKeyDown={keys}
      style={pt.left != null ? { left: pt.left, top: pt.top } : undefined}
      className={`fixed z-50 bg-surface border border-line shadow-[var(--sh-lg)] p-2 flex flex-col gap-1 ${pt.left != null ? 'w-[300px] rounded-lg' : 'inset-x-0 bottom-0 rounded-t-xl max-sm:pb-4 sm:left-auto sm:right-4 sm:bottom-4 sm:w-[300px] sm:rounded-lg'}`}>
      <div className="flex items-center gap-2 text-[12px]"><b className="flex-1 min-w-0 truncate">{p.name}</b>
        <span className="num text-muted">{fmt(Math.round(perUnit))}đ/{un}</span>
        <button className="btn ghost ib sm" aria-label="Đóng" onClick={onClose}><X /></button></div>
      {!p.pour && <div className="text-[11.5px] text-muted" data-testid="amt-left">{lft}</div>}
      {p.pour && <>
        <div className="flex gap-1 flex-wrap" role="radiogroup" aria-label="Chọn màu" data-testid="amt-col">
          {[...new Map(vs.map((k) => [k.split('-')[0], k])).entries()].map(([c, k]) => (
            <button key={k} role="radio" aria-checked={vid?.split('-')[0] === c} className={`btn sm ${vid?.split('-')[0] === c ? 'pri' : ''}`} onClick={() => setVid(k)}>{c}</button>))}
        </div>
        {vid && <div className="text-[11.5px] text-muted" data-testid="amt-stock">{vid.replace('-', '/')}: {p.variants!.stock[vid] ?? 0} {canW(pourSize(p, vid))} nguyên · đang khui còn {String(pourOpen(p, vid)).replace('.', ',')} lít</div>}
      </>}
      {vk.length > 0 && <div className="flex gap-1 flex-wrap" role="radiogroup" aria-label="Chọn loại" data-testid="amt-vk">
        {vk.map((k) => <button key={k} role="radio" aria-checked={vid === k} data-vk={k} className={`btn sm max-w-full [overflow-wrap:anywhere] h-auto min-h-8 ${vid === k ? 'pri' : ''}`} onClick={() => setVid(k)}>{vnE(p, k)}</button>)}</div>}
      {rz.length > 0 && <div className="flex flex-col gap-1" data-testid="amt-rl"><span className="text-[11px] font-bold text-muted tracking-wide">CÓ SẴN · phím 1–9</span>
        {rz.map((z, i) => { const st = stockOf(z, null); return <button key={z.id} data-q="" data-rlz={z.id} className={`grid grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-2 min-h-11 px-2 rounded-md border hover:bg-surface-2 cursor-pointer text-[13px] text-left ${i === hl ? 'border-fg bg-surface-2' : 'border-line'}`} onClick={() => take(i)}>
          <span className="text-[11px] font-bold border border-line rounded text-center num">{i < 9 ? i + 1 : ''}</span>
          <span className="min-w-0 [overflow-wrap:anywhere]">{z.cb?.rln || z.name}{setsOf(z.id).length > 0 && <span className="tag ml-1 !h-auto">KM</span>}<span className="block text-[11px] text-muted">{st > 0 ? `còn ${String(Math.round(st * 1000) / 1000).replace('.', ',')}` : <b>HẾT · ra lẻ ngay khi bán</b>}{needMix(z) && st > 0 ? ' · cần ra lẻ' : ''}</span></span>
          <b className="num">{fmt(groupPrice(z, null, g, 1).price)}đ</b></button>; })}
      </div>}
      <span className="text-[11px] font-bold text-muted tracking-wide mt-1" data-testid="amt-dong">ĐONG · CÂN TẠI CHỖ</span>
      {qs.map((q) => {
        const r = parseQty(p, q), tot = r.err === undefined ? calc({ ...line(r.qty), as: r.as ?? q }, g).total : 0;
        return <button key={q} data-q={q} data-one={q === '1 ' + un || undefined} className="flex items-center justify-between min-h-11 px-2.5 rounded-md border border-line hover:bg-surface-2 cursor-pointer text-[13px]" onClick={() => add(q)}>
          <span>{q}</span><b className="num">{fmt(tot)}đ</b></button>;
      })}
      {(big || (p.pour && vid)) && <span className="text-[11px] font-bold text-muted tracking-wide mt-1" data-testid="amt-ng">NGUYÊN</span>}
      {big && <button data-q="" data-whole="" className="flex items-center justify-between min-h-11 px-2.5 rounded-md border border-dashed border-line hover:bg-surface-2 cursor-pointer text-[13px]" onClick={() => { pos.addLine(pid, vk.length ? vid : null, big.n, 1); onClose(); }}>
          <span>Nguyên {big.n} {String(big.f).replace('.', ',')} {un}</span>{((t) => (t > 0 ? <b className="num">{fmt(t)}đ</b> : <span className="text-muted text-[12px]">chưa có giá</span>))(calc({ pid, vid: vk.length ? vid : null, unit: big.n, qty: 1, override: null }, g).total)}</button>}
      {p.pour && vid && (() => {
        const c = wholeChip(p, vid);
        return <button data-q="" data-whole="" disabled={c.n < 1} className="flex items-center justify-between min-h-11 px-2.5 rounded-md border border-dashed border-line hover:bg-surface-2 cursor-pointer text-[13px] disabled:opacity-50 disabled:cursor-not-allowed"
          onClick={() => { pos.addLine(pid, vid, p.units[0].n, 1); onClose(); }}>
          <span>{c.txt} <span className="text-muted">· không đong</span></span>{c.n > 0 && <b className="num">{fmt(groupPrice(p, vid, g, 1).price)}đ</b>}</button>;
      })()}
      <div className="flex items-center gap-1 mt-1">
        <input ref={inp} id="amt-in" className="fld flex-1 min-w-0 !h-9" inputMode="decimal" placeholder="Lượng khác" aria-label="Lượng khác" value={txt}
          onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { if (hl >= 0 && !e.altKey) take(hl); else add(full); } }} />
        <span className="inline-flex" role="radiogroup" aria-label="Đơn vị">{FAMW[fam].map((u) => (
          <button key={u} role="radio" aria-checked={unit === u} data-u={u} className={`btn sm !h-9 ${unit === u ? 'pri' : ''}`} onClick={() => { setUnit(u); inp.current?.focus(); }}>{u}</button>))}</span>
        <button className={`btn ghost ib sm !h-9 ${pad ? 'on' : ''}`} aria-label="Bàn phím số" aria-pressed={pad} title="Bàn phím số" onClick={() => setPad(!pad)}><Keyboard /></button>
      </div>
      {warn && <div className="text-[11.5px] border-l-[3px] border-fg bg-surface-2 px-1.5 py-0.5" data-testid="amt-warn">{warn}</div>}
      <div className="text-[11.5px] text-muted min-h-[18px]" aria-live="polite" data-testid="amt-pv">{hl >= 0 ? <><b className="text-fg">Có {rz[hl].cb?.rln || rz[hl].name} sẵn</b> · Enter: lấy cỡ sẵn · Alt+Enter: đong ({prev})</> : prev}</div>
      {pad && <div className="grid grid-cols-3 gap-1" data-testid="amt-pad">
        {['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', ',', '⌫'].map((k) => (
          <button key={k} className="btn !h-11 text-[16px] num" onClick={() => setTxt((t) => (k === '⌫' ? t.slice(0, -1) : t + k))}>{k}</button>))}
        <button className="btn pri !h-11 col-span-3" disabled={!full || x?.err !== undefined} onClick={() => add(full)}>THÊM VÀO GIỎ</button>
      </div>}
    </div>
  );
}
