/* MH-15 W1 (DUYỆT WIREFRAME mh-15.html): ô chọn NCC gõ tìm dùng chung — mã, tên, tên gợi nhớ, SĐT (không dấu) · ↑ ↓ Enter · Esc đóng danh sách.
   Trả NCC, Đơn mua nhà xe, Gán NCC cho phiếu mua lẻ. (Hộp Nhập hàng có ô riêng: thêm NCC mới / mua lẻ ngay trong danh sách.) */
import { useState } from 'react';
import { phoneText } from '../lib/party';
import { supLab, supTxt } from '../lib/pur';
import { match } from '../lib/search';
import { usePos } from '../pos/usePos';

export function SupPick({ id, sid, onPick, disabled, autoFocus, ph = 'Gõ tên / mã / SĐT NCC' }: { id: string; sid: string; onPick: (sid: string) => void; disabled?: boolean; autoFocus?: boolean; ph?: string }) {
  const S = usePos().pur, cur = S.sup.find((x) => x.id === sid);
  const [q, setQ] = useState<string | null>(null), [hi, setHi] = useState(0);
  const ls = q === null ? [] : S.sup.filter((x) => !q.trim() || match(q, supTxt(x, phoneText(x)))).slice(0, 8);
  const pick = (x: string) => { setQ(null); if (x !== sid) onPick(x); };
  return <div className="relative min-w-0">
    <input id={id} className="fld" role="combobox" aria-expanded={q !== null} aria-controls={id + '-l'} aria-autocomplete="list" autoComplete="off" autoFocus={autoFocus} disabled={disabled}
      placeholder={ph} value={q ?? (cur ? supLab(cur) : '')} onFocus={(e) => { setQ(''); setHi(Math.max(0, S.sup.findIndex((x) => x.id === sid))); e.target.select(); }} onBlur={() => setQ(null)}
      onChange={(e) => { setQ(e.target.value); setHi(0); }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && q !== null) { e.stopPropagation(); setQ(null); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (ls.length) setHi((hi + (e.key === 'ArrowDown' ? 1 : ls.length - 1)) % ls.length); }
        else if (e.key === 'Enter' && ls[hi]) { e.preventDefault(); pick(ls[hi].id); }
      }} />
    {q !== null && <div id={id + '-l'} role="listbox" aria-label="Nhà cung cấp" className="absolute left-0 right-0 top-full z-20 bg-surface shadow-[var(--sh-lg)] border border-line rounded-b-lg max-h-64 overflow-auto">
      {ls.map((x, i) => <button key={x.id} type="button" role="option" aria-selected={i === hi} data-sid={x.id} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(x.id)}
        className={`block w-full min-h-11 px-2 py-1.5 text-left text-[13px] cursor-pointer hover:bg-surface-2 [overflow-wrap:anywhere] ${i === hi ? 'bg-primary/10 font-semibold' : ''}`}>{supLab(x)}{x.phone && <span className="text-muted text-[11.5px]"> · {x.phone}</span>}</button>)}
      {!ls.length && <div className="px-2 py-2 text-[12.5px] text-muted">Không có NCC khớp "{q}"</div>}
    </div>}
  </div>;
}
