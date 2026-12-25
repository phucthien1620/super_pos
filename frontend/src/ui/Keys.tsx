/* KBD (brd.md 4.28): bộ phím dùng chung mọi màn, mọi nghiệp vụ (wireframe duyệt: docs/wireframes/_shared/app.js).
   Ctrl+Enter = nút chính (.btn.pri ở chân) của popup trên cùng · Alt+chữ = nút có data-k trong popup trên cùng (không có popup: cả trang)
   Ctrl+S = nút data-save (lưu tạm) · Giữ Alt = hiện nhãn phím trên nút · F1 = trợ giúp của khối đang đứng (nút ? trong [data-help] / hộp gần nhất), không có thì bảng phím tắt · ? (khi không gõ trong ô) / Ctrl+/ = bảng phím tắt.
   Trang/hộp tự xử lý phím trước thì gọi preventDefault, bộ dùng chung bỏ qua. */
import { BackChip } from './Go';
import { useEffect, useState } from 'react';
import { match } from '../lib/search';
import { keysHelp, Modal } from './Modal';
import { PrintModal, type PrintDoc } from './Print';
import { usePos } from '../pos/usePos';

/* phím, chức năng, (tuỳ) việc làm luôn khi bấm dòng trong bảng phím tắt */
type K = [string, string, (() => void)?, string?]; /* POS-19: cột 4 = nhóm trong bảng phím (thiếu: "Phím riêng của màn này") */
const COMMON: K[] = [
  ['Enter', 'Xác nhận ô / dòng đang chọn, sang bước kế'], ['Esc', 'Lùi một bước: xoá ô tìm → đóng popup'], ['↑ ↓', 'Di chuyển trong danh sách, kết quả tìm, bảng'],
  ['Tab', 'Sang ô kế theo thứ tự nhìn'], ['Space', 'Tích / bỏ tích dòng đang chọn'], ['Ctrl+Enter', 'Nút chính của hộp thoại (lưu / áp / hoàn tất)'],
  ['Ctrl+Z', 'Hoàn tác lần thêm hàng gần nhất'], ['Ctrl+S', 'Lưu tạm (nháp) · POS: giữ bill'], ['Alt+chữ', 'Nút có nhãn phím (giữ Alt để xem)'],
  ['SL*tên', 'Ô tìm hàng: thêm luôn số lượng (5*keo, 2 bịch*ốc)'], ['F1', 'Trợ giúp của khối đang đứng'], ['? / Ctrl+/', 'Bảng phím tắt này'],
  ['◥ góc ô hàng', 'Hàng nên mời khách trước (Alt+I xem lời gợi ý)'], /* UT-1 cờ ưu tiên bán: chỉ người bán biết quy ước */
];
let pageKeys: K[] = [], hardKeys: string[] = [];
/* phím riêng của màn đang đứng (hiện trong bảng phím tắt); gán mỗi lần vẽ để việc "làm luôn" dùng trạng thái mới nhất, rời màn thì xoá */
export function usePageKeys(k: K[]) {
  pageKeys = k;
  useEffect(() => () => { pageKeys = []; }, []);
}
/* PK-2: chữ Alt màn này tự bắt và làm việc KHÁC nút (đường dự phòng cùng việc với nút thì không khai). Nút cùng chữ đang hiện thì màn phải nhường (keyBtn);
   bảng phím tắt + e2e "phim" báo trùng. Nút chính là dạng nhìn thấy của phím riêng (cùng việc) gắn data-hard để không bị báo */
export function useHardKeys(ls: string[]) {
  hardKeys = ls;
  useEffect(() => () => { hardKeys = []; }, []);
}
/* nút có phím Alt+k đang hiện trong hộp trên cùng (không có hộp: cả trang) → phím ghi cứng của màn nhường cho nút */
export const keyBtn = (k: string) => first(`[data-k="${k}"]`); /* k như data-k: chữ thường, Shift = tiền tố S */
/* e2e "phim": đọc phím ghi cứng của màn đang đứng */
if (typeof window !== 'undefined') (window as unknown as { __sposKeys: () => { hard: string[]; page: string[] } }).__sposKeys = () => ({ hard: hardKeys, page: pageKeys.map((x) => x[0]) });

const vis = (el: Element) => !!((el as HTMLElement).offsetWidth || (el as HTMLElement).offsetHeight || el.getClientRects().length);
const scope = (): ParentNode => { const m = document.querySelectorAll('[data-modal]'); return m.length ? m[m.length - 1] : document; };
const first = (sel: string) => [...scope().querySelectorAll<HTMLButtonElement>(sel)].find((b) => vis(b) && !b.disabled);
export const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '');

type Row = { g: string; k: string; t: string; run?: () => void };
/* bảng phím tắt (DUYỆT WIREFRAME Nút khách hỏi + bảng phím tắt): 3 nhóm · ô tìm không dấu · ↑↓ Enter / bấm dòng có ↵ = làm luôn · phím trùng → ⚠ */
function openRows(): { rows: Row[]; dup: string[] } {
  const sc = scope(), inM = sc !== document, bs = [...sc.querySelectorAll<HTMLElement>('[data-k]')].filter(vis).filter((b) => !(b as HTMLButtonElement).disabled);
  const lab = (b: HTMLElement) => (b.textContent?.trim() || b.title || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').slice(0, 70);
  const btn: Row[] = bs.map((b) => ({ g: inM ? 'Trên hộp đang mở' : 'Trên màn đang mở', k: b.dataset.kl ?? 'Alt+' + b.dataset.k!.toUpperCase(), t: lab(b), run: () => b.click() }));
  const pg: Row[] = pageKeys.map(([k, t, run, g]) => ({ g: g ?? 'Phím riêng của màn này', k, t, run }));
  const rows: Row[] = [...(inM ? [...btn, ...pg] : [...pg, ...btn]), ...COMMON.map(([k, t]) => ({ g: 'Dùng chung mọi nghiệp vụ', k, t }))]; /* POS-19 B: không có hộp mở → phím của màn (Phím F) lên đầu */
  const by: Record<string, string[]> = {};
  for (const b of bs) (by[b.dataset.k!] ??= []).push(lab(b));
  const dup = [...Object.entries(by).filter(([, v]) => v.length > 1).map(([k, v]) => `Alt+${k.toUpperCase()}: ${v.length} nút (${v.join(' · ')})`),
    ...(inM ? [] : hardKeys.filter((k) => bs.some((b) => b.dataset.k === k && !b.hasAttribute('data-hard'))).map((k) => `Alt+${k.toUpperCase()}: phím riêng của màn trùng nút "${by[k][0]}"`))];
  return { rows, dup };
}
export function KeysLayer() {
  const [help, setHelp] = useState<{ rows: Row[]; dup: string[] } | null>(null), [q, setQ] = useState(''), [sel, setSel] = useState(0), [prt, setPrt] = useState<PrintDoc | null>(null), pos = usePos();
  const show = () => { setHelp(openRows()); setQ(''); setSel(0); };
  keysHelp.open = show;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Alt') document.body.classList.add('kbd-on');
      if (e.defaultPrevented) return;
      const ctrl = e.ctrlKey || e.metaKey;
      /* KBD-09 */
      if (ctrl && !e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); first('[data-save]')?.click(); return; }
      /* KBD-01: chờ ô số đang gõ chốt giá trị (NumInput chốt ở Ctrl+Enter) rồi mới bấm nút chính */
      if (ctrl && e.key === 'Enter') {
        if (!document.querySelector('[data-modal]')) return;
        e.preventDefault(); setTimeout(() => first('[data-foot] .btn.pri:not([role=radio])')?.click());
        return;
      }
      if (e.altKey && !ctrl && /^[a-z]$/i.test(e.key)) {
        const b = first(`[data-k="${(e.shiftKey ? 'S' : '') + e.key.toLowerCase()}"]`);
        if (b) { e.preventDefault(); b.click(); }
        /* Lát C · B8: Alt+Y = Sổ chứng từ ở mọi trang (khi không có hộp / nút nào dùng phím này) */
        else if (!e.shiftKey && e.key.toLowerCase() === 'y' && !document.querySelector('[data-modal]') && !location.hash.startsWith('#/so-chung-tu')) { e.preventDefault(); location.hash = '#/so-chung-tu'; }
        return;
      }
      /* ?-2: F1 = nút ? của khối đang đứng */
      const blk = e.key === 'F1' && (document.activeElement as HTMLElement | null)?.closest('[data-help],[data-modal]');
      const hb = blk && [...blk.querySelectorAll<HTMLButtonElement>('[data-help-btn]')].find((b) => b.closest('[data-help],[data-modal]') === blk || b.closest('[data-modal]') === blk);
      if (hb) { e.preventDefault(); hb.click(); return; }
      if (e.key === 'F1' || (e.key === '?' && !typing()) || (ctrl && e.key === '/')) { e.preventDefault(); show(); }
    };
    const up = (e: KeyboardEvent) => e.key === 'Alt' && document.body.classList.remove('kbd-on');
    const blur = () => document.body.classList.remove('kbd-on');
    document.addEventListener('keydown', down); document.addEventListener('keyup', up); addEventListener('blur', blur);
    return () => { document.removeEventListener('keydown', down); document.removeEventListener('keyup', up); removeEventListener('blur', blur); };
  }, []);
  if (prt) return <PrintModal d={prt} onClose={() => setPrt(null)} onPrint={pos.toast} />;
  if (!help) return null;
  const rs = help.rows.filter((r) => match(q, r.k + ' ' + r.t + ' ' + r.g)), at = Math.max(0, Math.min(sel, rs.length - 1));
  const run = (r?: Row) => { if (!r?.run) return; setHelp(null); setTimeout(r.run, 30); };
  let g = '';
  return (
    <Modal title="Phím tắt" onClose={() => setHelp(null)} footer={<button className="btn max-sm:min-h-11" data-testid="keys-print" title="In 1 trang A4 dán cạnh quầy" onClick={() => { setPrt(keysDoc(help.rows)); setHelp(null); }}>In bảng phím</button>}>
      {help.dup.length > 0 && <div className="alert warn mb-2 text-[12.5px]" data-testid="keys-dup">⚠ Phím trùng: {help.dup.join(' · ')}</div>}
      <input autoFocus className="fld" id="keys-q" aria-label="Tìm phím tắt" placeholder="Tìm theo việc · VD: khach hoi, in" value={q} autoComplete="off"
        onChange={(e) => { setQ(e.target.value); setSel(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setSel((at + (e.key === 'ArrowDown' ? 1 : rs.length - 1)) % Math.max(1, rs.length)); }
          else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); run(rs[at]); }
        }} />
      <div data-testid="keys" className="mt-1.5 max-h-[60dvh] overflow-auto">
        {rs.map((r, i) => { const hd = r.g !== g; g = r.g; return <div key={r.g + r.k + r.t + i}>
          {hd && <h3 className="text-[12px] font-semibold text-muted mt-2 mb-1">{r.g}</h3>}
          <div role={r.run ? 'button' : undefined} data-i={i} aria-selected={i === at} onMouseMove={() => setSel(i)} onClick={() => run(r)} title={r.run ? 'Bấm / Enter: làm luôn' : undefined}
            className={`flex gap-3 items-baseline py-1 px-1 border-b border-line text-[12.5px] ${r.run ? 'cursor-pointer' : ''} ${i === at ? 'bg-primary/12' : ''}`}>
            <kbd className="num text-[11px] border border-line rounded px-1.5 py-0.5 bg-surface-2 whitespace-nowrap">{r.k}</kbd><span className="flex-1">{r.t}</span>{r.run && <span className="text-muted" aria-hidden>↵</span>}</div></div>; })}
        {!rs.length && <p className="text-muted text-center py-4 m-0">Không có phím nào khớp "{q}"</p>}
      </div>
      <p className="text-[11.5px] text-muted mt-2 mb-0">↑↓ chọn · Enter / bấm dòng có ↵ = làm luôn · Esc đóng · giữ Alt: hiện nhãn phím trên nút</p>
    </Modal>
  );
}
/* nút "Phím tắt ?" cho thanh đầu các màn (điện thoại: trong ☰) */
export function KeysBtn({ short }: { short?: boolean }) { /* short: thanh trên POS chật → chỉ "?", < 1024 px dùng ☰ › Phím tắt / F1 */
  return <>{!short && <BackChip />}<button className={`btn ghost sm ${short ? '!px-2 font-bold max-lg:hidden' : 'max-sm:hidden'}`} id="keys-btn" title="Phím tắt của màn này (F1 · ?)" aria-label="Phím tắt" onClick={() => keysHelp.open()}>{short ? '?' : 'Phím tắt ?'}</button></>;
}
/* POS-19 B: bảng phím in 1 trang A4 (xem trước ở khung in chung) — mọi nhóm của bảng đang mở, 2 cột */
export function keysDoc(rows: Row[]): PrintDoc {
  const gs = [...new Set(rows.map((r) => r.g))];
  return { type: 'Bảng phím tắt', title: 'BẢNG PHÍM TẮT', def: 'A4', raw: () => <div style={{ columnCount: 2, columnGap: 24, fontSize: 11.5 }}>{gs.map((g) => <div key={g} style={{ breakInside: 'avoid', marginBottom: 10 }}>
    <b style={{ display: 'block', borderBottom: '1px solid #999', marginBottom: 3 }}>{g}</b>
    {rows.filter((r) => r.g === g).map((r, i) => <div key={i} style={{ display: 'flex', gap: 8, padding: '1px 0' }}><b style={{ flex: 'none', minWidth: 92 }}>{r.k}</b><span>{r.t}</span></div>)}</div>)}</div> };
}
