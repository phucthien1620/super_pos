/* H2 In tem (DUYỆT WIREFRAME Hàng hoá · In tem 2026-10-12: hang-hoa.html temOpen, TK1–TK7): Tem SP 35×22 (cuộn 1 hàng) / 72×22 (2 tem một hàng) · Tem kệ 50×30 / 60×40.
   Mở từ: thanh chọn nhiều · hồ sơ hàng · lọc "Cần in lại tem kệ" · sau Nhập hàng / hộp thông tin POS (#/hang-hoa?tem=pid:loại*SL,…&kind=sp).
   TK1 tem kệ hàng nhiều loại: mỗi loại một tem (mặc định) / gộp 1 tem bảng giá · TK2 mở với loại cụ thể → chỉ chọn sẵn loại đó · TK3 tem kệ in giá hay không
   · TK4 tên cửa hàng (mỗi mẫu nhớ riêng, mặc định tắt) · TK6 bàn phím · TK7 lọc / chọn / SL cho cả Tem SP. Tem kệ không bao giờ in giá nhóm / vốn.
   H8 (hang-hoa.html temBar): Mã vạch Tự động (mã hãng đơn vị chính nếu có, không thì tự sinh) · Luôn tự sinh · Luôn mã hãng (loại chưa có mã hãng → in tự sinh, báo số tem).
   Chưa có mã nào (hàng vừa tạo, máy chủ chưa cấp) → in Mã SP (Code128) như trước. */
import { useEffect, useState } from 'react';
import { byId, reprint, shop } from '../data/mock';
import { barSvg } from '../lib/code128';
import { barsOf, SRCN } from '../lib/bars';
import { priced, vkeys, vnE } from '../lib/items';
import { baseOf, calc, fmt, skuOf, unitsOf } from '../lib/pricing';
import { page, sendPrint } from '../lib/printq';
import { fresh } from '../lib/sync';
import { norm } from '../lib/search';
import type { Product } from '../lib/types';
import { vparts } from '../lib/variant';
import { usePos } from '../pos/usePos';
import { Modal } from '../ui/Modal';

export interface TemRow { pid: string; k?: string | null; n?: number }
type Kind = 'sp' | 'ke';
const KEY = 'spos.hh.tem.v1';
type BarM = 'auto' | 'gen' | 'hang';
const O0 = { kind: 'sp' as Kind, ssp: '72x22', ske: '50x30', keMode: 'each' as 'each' | 'gop', bar: 'auto' as BarM,
  sp: { store: 0, name: 1, vn: 1, code: 1, price: 0 }, ke: { store: 0, price: 1, u2: 1, code: 1, shelf: 1, day: 1, bar: 1 } };
type Opts = typeof O0;
const load = (): Opts => { try { const x = JSON.parse(localStorage.getItem(KEY) || '{}'); return { ...O0, ...x, sp: { ...O0.sp, ...x.sp }, ke: { ...O0.ke, ...x.ke } }; } catch { return O0; } };
/* TK1 / TK3: tem kệ tắt giá thì chỉ còn mỗi loại một tem, liệt kê cả loại chưa có giá */
const each = (o: Opts) => o.kind === 'sp' || o.keMode === 'each' || !o.ke.price;
const ksOf = (p: Product, o: Opts) => (o.kind === 'ke' && !o.ke.price ? vkeys(p) : priced(p));

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/* mã in dưới vạch (fb = muốn mã hãng nhưng loại chưa có → in tự sinh) */
export function barOf(p: Product, k: string | null, m: BarM = 'auto') {
  const bs = barsOf(p, k), h = bs.find((b) => b.src === 'hang' && b.u === p.units[0].n), a = bs.find((b) => b.src === 'auto');
  const b = m === 'gen' ? a ?? h : h ?? a;
  return b ? { c: b.c, src: SRCN[b.src], fb: m === 'hang' && !h } : { c: skuOf(p, k), src: 'Mã SP', fb: false };
}
const bar = (c: string, h: number) => { try { return `<div class="tm-b" style="height:${h}mm">${barSvg(c)}</div><div class="tm-bn">${esc(c)}</div>`; } catch { return `<div class="tm-bn">${esc(c)}</div>`; } };

/* CSS tem theo mm (Print Agent in đúng kích thước thật theo DPI máy in tem) */
const CSS = `.tm{box-sizing:border-box;background:#fff;color:#000;padding:1mm 1.5mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.3mm;font:7.5pt/1.15 Arial,sans-serif;text-align:center;overflow:hidden}
.tm-n{font-weight:700;font-size:8pt;max-width:100%;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}.tm-n.n2{font-size:7pt;line-height:1.1}.tm-b{width:100%}.tm-b svg{display:block}.tm-bn{font-size:6.5pt;letter-spacing:.4px}.tm-l{font-size:6.5pt}.tm-st{font-size:6pt;letter-spacing:.2px}
.tm.ke{align-items:flex-start;text-align:left;justify-content:flex-start;font-size:8pt;padding:1.5mm 2mm}.tm.ke .tm-n{font-size:10pt}
.tm-pr{font-size:20pt;font-weight:700;line-height:1.05}.tm-pr small{font-size:8pt;font-weight:400}.tm-pl{font-size:7.5pt}
.tp{display:flex;width:max-content;gap:2mm;background:#fff}`;

function label(l: { p: Product; k: string | null }, o: Opts) {
  const { p, k } = l, b = barOf(p, k, o.bar), sn = shop.store?.name ?? '';
  const st = o[o.kind].store && sn ? `<div class="tm-st">${esc(sn.slice(0, 26))}</div>` : '';
  if (o.kind === 'sp') {
    /* A2: tên đủ, tối đa 2 dòng (tên dài thu chữ 7pt, mã vạch thấp lại 1mm), không cắt cứng 22 ký tự */
    const s = o.sp, [w, h] = o.ssp === '72x22' ? [35, 22] : o.ssp.split('x').map(Number), n2 = s.name && p.name.length > 24;
    return `<div class="tm" style="width:${w}mm;height:${h}mm">${st}${s.name ? `<div class="tm-n${n2 ? ' n2' : ''}">${esc(p.name)}</div>` : ''}${s.vn && k ? `<div>${esc(vnE(p, k))}</div>` : ''}${bar(b.c, (st ? 6 : 7) - (n2 ? 1 : 0) - (n2 && s.vn && k ? 1 : 0))}`
      + `<div class="tm-l">${s.code && b.src !== 'Mã SP' ? esc(skuOf(p, k)) : ''}${s.price ? ' · ' + fmt(baseOf(p, k) || 0) + 'đ' : ''}</div></div>`;
  }
  const s = o.ke, [w, h] = o.ske.split('x').map(Number), multi = !!p.variants && !k, u2 = multi ? undefined : unitsOf(p, k)[1]; /* Lát V: đơn vị phụ CỦA LOẠI (hộp 20 / 10…; loại không có thì không in) */
  const body = multi
    ? `<div class="tm-pl">${priced(p).slice(0, 6).map((x) => `${esc(vnE(p, x))} <b>${fmt(p.variants!.price[x])}</b>`).join('<br>')}${priced(p).length > 6 ? `<br>… ${priced(p).length} loại` : ''}</div>`
    : s.price ? `<div class="tm-pr">${fmt(baseOf(p, k) || 0)}<small>đ/${esc(p.units[0].n)}</small></div>${s.u2 && u2 ? `<div>${esc(u2.n)} ${String(u2.f).replace('.', ',')}: ${fmt(calc({ pid: p.id, vid: k, unit: u2.n, qty: 1, override: null }, 'Lẻ').unitPrice)}đ</div>` : ''}` : '';
  const tl = [s.code ? skuOf(p, k) : '', s.shelf && p.shelf ? p.shelf : '', s.day ? new Date().toLocaleDateString('vi-VN') : ''].filter(Boolean).map(esc).join(' · ');
  return `<div class="tm ke" style="width:${w}mm;height:${h}mm">${st}<div class="tm-n">${esc(p.name)}${k ? ' ' + esc(vnE(p, k)) : ''}</div>${body}<div class="tm-l">${tl}</div>${s.bar && !multi ? bar(b.c, s.price ? 4 : 8) : ''}</div>`;
}
/* mỗi [data-page] = một lần in của máy in tem (72×22: 2 tem một hàng) */
export function temHtml(ls: { p: Product; k: string | null; n: number }[], o: Opts) {
  const all = ls.flatMap((l) => Array.from({ length: l.n }, () => label(l, o)));
  const per = o.kind === 'sp' && o.ssp === '72x22' ? 2 : 1, pages: string[] = [];
  for (let i = 0; i < all.length; i += per) pages.push(`<div class="tp" data-page>${all.slice(i, i + per).join('')}</div>`);
  return page(`<style>${CSS}</style>${pages.join('')}`);
}

interface Line { p: Product; k: string | null; key: string; n: number; sel: boolean; vis: boolean }
/* mọi dòng có thể in (cả dòng chưa chọn / bị lọc ẩn). TK2: mở với loại cụ thể → liệt kê đủ loại, chỉ chọn sẵn loại đó */
function build(rows: TemRow[], o: Opts, n: Record<string, number>, sel: Record<string, boolean>): Omit<Line, 'vis'>[] {
  const g = new Map<string, { p: Product; all: boolean; pre: Record<string, number>; n: number }>();
  for (const r of rows) {
    const p = byId(r.pid); if (!p) continue;
    const x = g.get(p.id) ?? { p, all: false, pre: {}, n: 1 }; g.set(p.id, x);
    if (r.k) x.pre[r.k] = r.n ?? 1; else { x.all = true; x.n = r.n ?? 1; }
  }
  return [...g.values()].flatMap((x) => {
    const p = x.p, pre = Object.keys(x.pre);
    const ks = !p.variants ? [''] : each(o) ? [...new Set([...ksOf(p, o), ...pre])] : [...(x.all ? [''] : []), ...pre];
    return ks.map((k) => { const key = p.id + '|' + k; return { p, k: k || null, key, n: n[key] ?? x.pre[k] ?? x.n, sel: sel[key] ?? (!k || x.all || x.pre[k] != null) }; });
  });
}
/* mỗi từ gõ phải khớp ĐẦU một từ / giá trị: "21" = Ø21, không khớp dày 2.1 (ô tìm chung khớp chữ số ở bất kỳ đâu) */
function visible(l: Omit<Line, 'vis'>, q: string, ch: string[]) {
  const p = l.p;
  let ws = norm(`${p.name} ${p.alias} ${p.code}`).split(/[\s/]+/);
  if (l.k) ws = ws.concat(vparts(l.k).map(norm), norm(vnE(p, l.k)).split('/'));
  if (!norm(q).trim().split(/\s+/).filter(Boolean).every((t) => ws.some((w) => w.startsWith(t)))) return false;
  if (!ch.length) return true;
  if (!l.k) return false;
  const by: Record<string, string[]> = {};
  for (const c of ch) { const j = c.indexOf(':'); (by[c.slice(0, j)] ??= []).push(c.slice(j + 1)); }
  const A = p.variants!.attrs, ps = vparts(l.k); /* cùng thuộc tính: HOẶC · khác thuộc tính: VÀ */
  return Object.entries(by).every(([key, vs]) => { const i = A.findIndex((a) => (a.key ?? a.label) === key); return i >= 0 && vs.includes(ps[i]); });
}

export function TemModal({ rows, kind, onClose }: { rows: TemRow[]; kind?: Kind; onClose: () => void }) {
  const pos = usePos();
  const [o, setO] = useState<Opts>(() => ({ ...load(), ...(kind ? { kind } : {}) }));
  const [n, setN] = useState<Record<string, number>>({}), [sel, setSel] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState(''), [ch, setCh] = useState<Record<string, boolean>>({}), [cur, setCur] = useState('');
  /* lấy giá mới nhất trước khi in (máy khác có thể vừa đổi giá: tem kệ không được in giá cũ) */
  const [ready, setReady] = useState(false);
  useEffect(() => {
    fresh([...new Set(rows.map((r) => r.pid))]).catch((e) => pos.toast('Không lấy được giá mới nhất từ máy chủ, tem in theo giá trên máy này: ' + (e instanceof Error ? e.message : String(e)))).finally(() => setReady(true));
  }, []);
  const put = (x: Partial<Opts>) => setO({ ...o, ...x });
  const chOn = Object.keys(ch).filter((c) => ch[c]);
  const lines: Line[] = build(rows, o, n, sel).map((l) => ({ ...l, vis: visible(l, q, chOn) }));
  const vis = lines.filter((l) => l.vis), chosen = lines.filter((l) => l.sel && l.n > 0), tot = chosen.reduce((a, l) => a + l.n, 0);
  const fbN = chosen.filter((l) => (!l.p.variants || l.k) && barOf(l.p, l.k, o.bar).fb).reduce((a, l) => a + l.n, 0);
  const hid = chosen.filter((l) => !l.vis).length, sp = o.kind === 'sp', multi = rows.some((r) => byId(r.pid)?.variants), sn = shop.store?.name ?? '';
  const curL = lines.find((l) => l.key === cur) ?? vis.find((l) => l.sel) ?? lines[0];
  /* chip giá trị thuộc tính, gom theo thuộc tính */
  const chips = new Map<string, { t: string; pre: string; vs: string[] }>();
  for (const l of lines) if (l.k) l.p.variants!.attrs.forEach((a, i) => { const v = vparts(l.k)[i] ?? ''; if (!v) return; const ak = a.key ?? a.label, c = chips.get(ak) ?? { t: a.label, pre: a.pre ?? '', vs: [] }; chips.set(ak, c); if (!c.vs.includes(v)) c.vs.push(v); });
  const setVis = (f: (l: Line) => boolean) => { const s = { ...sel }; vis.forEach((l) => { s[l.key] = f(l); }); setSel(s); };
  const [all, setAll] = useState('');
  const apply = () => { const v = +all.replace(/\D/g, '') || 1, m = { ...n }, s = { ...sel }; vis.forEach((l) => { m[l.key] = v; s[l.key] = true; }); setN(m); setSel(s); pos.toast(`SL ${v} tem cho mọi dòng đang hiện`); };
  const go = () => {
    if (!tot || !ready) return;
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* riêng tư */ }
    const ls = chosen;
    /* in đủ mọi loại của hàng → bỏ cả dòng "đổi giá cả hàng" (pid|) */
    const full = [...new Set(ls.map((l) => l.p))].filter((p) => p.variants && ksOf(p, o).every((k) => ls.some((l) => l.p === p && l.k === k))).map((p) => p.id + '|');
    const done = sp ? [] : [...ls.map((l) => (l.k ? l.key : l.p.id + '|*')), ...full], size = sp ? (o.ssp === '72x22' ? '72×22 (2 tem / hàng)' : '35×22') : o.ske.replace('x', '×');
    void sendPrint({ html: temHtml(ls, o), dev: 'tem', title: `${tot} tem ${sp ? 'SP' : 'kệ'} ${size}`, temDone: done }, pos.toast).then(() => {
      const cl = reprint.filter((x) => done.includes(x) || done.includes(x.split('|')[0] + '|*'));
      cl.forEach((x) => reprint.splice(reprint.indexOf(x), 1));
      pos.toast(`Đã gửi ${tot} tem ${sp ? 'SP' : 'kệ'} ${size} tới máy in tem${cl.length ? ` · bỏ ${cl.length} dòng khỏi "Cần in lại tem kệ"` : ''}`);
    }, (e) => pos.toast('Chưa gửi được lệnh in: ' + (e instanceof Error ? e.message : String(e))));
    onClose();
  };
  /* TK6: Enter / ↓ ↑ sang ô SL khác, Space bật / tắt chọn dòng */
  const move = (from: HTMLElement | null, d: number) => {
    const v = [...document.querySelectorAll<HTMLInputElement>('.tem-n')], x = v[from ? v.indexOf(from as HTMLInputElement) + d : 0];
    if (x) { x.focus(); x.select(); }
  };
  const slKey = (e: React.KeyboardEvent<HTMLInputElement>, l: Line) => {
    if (e.key === ' ') { e.preventDefault(); setSel({ ...sel, [l.key]: !l.sel }); return; }
    if (['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); move(e.currentTarget, e.key === 'ArrowUp' ? -1 : 1); }
  };
  const seg = (k: 'kind' | 'ssp' | 'ske' | 'keMode' | 'bar', xs: [string, string][], label: string) => (
    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={label}>{xs.map(([v, t]) => <button key={v} role="radio" aria-checked={o[k] === v} className={`btn sm ${o[k] === v ? 'pri' : ''}`} onClick={() => put({ [k]: v } as Partial<Opts>)}>{t}</button>)}</div>);
  const chk = (key: string, lb: string, dis = false) => { const g = o[o.kind] as Record<string, number>; return <label key={key} className={`flex items-center gap-1.5 ${dis ? 'opacity-50' : ''}`}><input type="checkbox" id={'tm-o-' + key} disabled={dis} checked={!!g[key] && !dis} onChange={(e) => put({ [o.kind]: { ...g, [key]: e.target.checked ? 1 : 0 } } as Partial<Opts>)} />{lb}</label>; };
  const seen = new Set<string>();
  return (
    <Modal size="xl" title={`In tem · ${lines.length} dòng`} onClose={onClose}
      footer={<><span className="flex-1 text-[12px] text-muted" id="tem-tot">{tot} tem · {chosen.length} dòng đã chọn{hid > 0 && <b data-testid="tem-hid"> ({hid} dòng đã chọn đang bị bộ lọc ẩn, vẫn in)</b>}</span><button className="btn" onClick={onClose}>Huỷ</button>
        <button className="btn pri" id="tem-go" disabled={!tot || !ready} onClick={go}>{ready ? `IN ${tot} TEM · Ctrl+Enter` : 'Đang lấy giá mới nhất…'}</button></>}>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); go(); } }}>
        <div className="flex flex-col gap-1.5 min-w-0">
          {(multi || lines.length > 8) && <>
            <input className="fld" id="tem-q" autoFocus autoComplete="off" aria-label="Lọc dòng in tem" placeholder="Lọc loại: gõ tên / thông số / mã, VD 21 1.6 · Enter xuống SL" value={q}
              onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); move(null, 0); } }} />
            {chips.size > 0 && <div className="flex flex-wrap gap-x-3 gap-y-1" data-testid="tem-chips">{[...chips].map(([key, c]) => (
              <span key={key} className="flex flex-wrap items-center gap-1"><span className="text-[11.5px] text-muted">{c.t}:</span>{c.vs.map((v) => { const id = key + ':' + v; return (
                <button key={v} className={`btn sm !h-6 !px-2 ${ch[id] ? 'pri' : ''}`} aria-pressed={!!ch[id]} data-chip={id} onClick={() => setCh({ ...ch, [id]: !ch[id] })}>{c.pre + v}</button>); })}</span>))}</div>}</>}
          <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]" data-testid="tem-tools">
            {q || chOn.length ? <span>Đang lọc <b>{vis.length}/{lines.length}</b></span> : <span><b>{lines.length}</b> dòng</span>}
            <button className="btn sm" id="tem-all" onClick={() => setVis(() => true)}>Chọn hết</button><button className="btn sm" id="tem-none" onClick={() => setVis(() => false)}>Bỏ hết</button>
            <span className="text-muted">· SL</span><input className="fld !w-14 !h-8 text-right" id="tem-set" inputMode="numeric" placeholder="1" aria-label="SL tem cho mọi dòng đang hiện" value={all}
              onChange={(e) => setAll(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); apply(); } }} />
            <button className="btn sm" id="tem-apply" onClick={apply}>Áp cho dòng đang hiện</button>
          </div>
          <div className="overflow-auto max-h-[46dvh]">
            <table className="w-full text-[12.5px]" data-testid="tem-rows"><thead><tr className="text-left text-muted text-[11.5px]"><th className="w-7" /><th className="font-medium">Hàng · loại</th><th className="font-medium">Mã vạch in</th><th className="font-medium text-right">SL tem</th></tr></thead>
              <tbody>{vis.length ? vis.flatMap((l, i) => {
                const p = l.p, grp = lines.filter((x) => x.p === p && x.k), out = [], sub = !!l.k && grp.length > 1, nm = p.name + (l.k ? ' ' + vnE(p, l.k) : '');
                if (sub && !seen.has(p.id)) {
                  seen.add(p.id);
                  const gv = grp.filter((x) => x.vis), on = gv.every((x) => x.sel);
                  out.push(<tr key={'g' + p.id} className="border-t border-line bg-surface-2" data-g={p.id}>
                    <td className="py-1"><input type="checkbox" id={'tg-' + p.id} aria-label={'Chọn mọi loại đang hiện của ' + p.name} checked={on} onChange={(e) => { const s = { ...sel }; gv.forEach((x) => { s[x.key] = e.target.checked; }); setSel(s); }} /></td>
                    <td colSpan={3}><label htmlFor={'tg-' + p.id}><b>{p.name}</b> · <span data-testid="tg-n">{grp.filter((x) => x.sel).length}/{grp.length} loại đã chọn</span></label></td></tr>);
                }
                const b = barOf(p, l.k, o.bar), gop = !!p.variants && !l.k;
                out.push(<tr key={l.key} data-key={l.key} className={`border-t border-line ${l.sel ? '' : 'opacity-55'} ${curL?.key === l.key ? 'bg-primary/8' : ''}`} onClick={() => setCur(l.key)}>
                  <td className="py-1"><input type="checkbox" className="tem-c" aria-label={'Chọn ' + nm} checked={l.sel} onChange={(e) => setSel({ ...sel, [l.key]: e.target.checked })} /></td>
                  <td className={sub ? 'pl-4' : ''}>{sub ? <b>{vnE(p, l.k!)}</b> : <>{p.name}{l.k ? <b> {vnE(p, l.k)}</b> : gop ? <span className="text-[11.5px] text-muted"> (bảng giá {priced(p).length} loại)</span> : null}</>}</td>
                  <td className="text-[11.5px]">{gop ? 'không in mã (bảng giá)' : <>{b.c} <span className="tag">{b.src}</span></>}</td>
                  <td className="text-right"><input className="fld !w-[72px] !h-8 text-right tem-n" inputMode="numeric" autoFocus={!multi && lines.length <= 8 && i === 0} aria-label={'SL tem ' + nm} value={l.n}
                    onFocus={() => setCur(l.key)} onKeyDown={(e) => slKey(e, l)}
                    onChange={(e) => { const v = +e.target.value.replace(/\D/g, '') || 0; setN({ ...n, [l.key]: v }); if (v && !l.sel) setSel({ ...sel, [l.key]: true }); }} /></td>
                </tr>);
                return out;
              }) : <tr><td colSpan={4} className="py-2 text-muted">Không dòng nào khớp bộ lọc</td></tr>}</tbody></table>
          </div>
          <p className="text-[11.5px] text-muted m-0">Bỏ chọn = không in (chọn lại được). Space trên ô SL: bật / tắt chọn dòng · Enter / ↓ ↑: sang dòng khác.</p>
        </div>
        <div className="flex flex-col gap-1.5 text-[12.5px]">
          <span className="lbl">Mẫu tem</span>{seg('kind', [['sp', 'Tem SP (dán hàng)'], ['ke', 'Tem kệ (giá)']], 'Mẫu tem')}
          <span className="lbl">Khổ</span>{sp ? seg('ssp', [['35x22', '35×22 · cuộn 1 hàng'], ['72x22', '72×22 · 2 tem / hàng']], 'Khổ tem SP') : seg('ske', [['50x30', '50×30'], ['60x40', '60×40']], 'Khổ tem kệ')}
          {!sp && multi && <><span className="lbl">Hàng nhiều loại</span>{o.ke.price ? seg('keMode', [['each', 'Mỗi loại một tem'], ['gop', 'Gộp 1 tem bảng giá']], 'Hàng nhiều loại')
            : <span className="text-[11.5px] text-muted" data-testid="tm-kem-off">Mỗi loại một tem (tắt Giá lẻ thì không gộp bảng giá được)</span>}</>}
          <span className="lbl">Mã vạch</span>{seg('bar', [['auto', 'Tự động (hãng nếu có)'], ['gen', 'Luôn tự sinh'], ['hang', 'Luôn mã hãng']], 'Mã vạch')}
          {fbN > 0 && <span className="text-[11.5px] text-muted" data-testid="tm-fb">{fbN} tem chưa có mã hãng (đơn vị chính) → in mã tự sinh</span>}
          <span className="lbl">Dòng chữ trên tem</span>
          <div className="flex flex-wrap gap-x-3 gap-y-1">{chk('store', 'Tên cửa hàng', !sn)}{sp ? [chk('name', 'Tên hàng'), chk('vn', 'Loại'), chk('code', 'Mã SP'), chk('price', 'Giá lẻ')]
            : [chk('price', 'Giá lẻ'), chk('u2', 'Giá đơn vị phụ', !o.ke.price), chk('code', 'Mã SP'), chk('shelf', 'Kệ'), chk('day', 'Ngày in'), chk('bar', 'Mã vạch nhỏ')]}</div>
          {!sn && <p className="text-[11.5px] text-muted m-0" data-testid="tm-nostore">Chưa nhập tên cửa hàng: Chủ nhập ở <a className="underline" href="#/mau-in">Mẫu in › Thông tin cửa hàng</a>.</p>}
          <span className="lbl">Xem trước · <span data-testid="tem-pv-n">{curL ? curL.p.name + (curL.k ? ' ' + vnE(curL.p, curL.k) : '') : ''}</span></span>
          {curL ? <div className="bg-surface-2 border border-line rounded-lg p-2 overflow-auto" data-testid="tem-prev"><style>{CSS}</style>
            <div className="inline-block border border-dashed border-black" style={{ zoom: 1.6 }} dangerouslySetInnerHTML={{ __html: label(curL, o) }} /></div> : <p className="text-muted">Chưa có dòng nào</p>}
          <p className="text-[11.5px] text-muted m-0">{sp ? 'Tem SP mặc định không in giá (giá đổi thì tem cũ không sai).' : 'Tem kệ không bao giờ in giá nhóm, vốn.'}</p>
        </div>
      </div>
    </Modal>
  );
}
