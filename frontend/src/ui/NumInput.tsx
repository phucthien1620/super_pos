import { useEffect, useRef, useState, type ChangeEvent, type InputHTMLAttributes } from 'react';

const group = (digits: string) => digits.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/* SO-1 ("đồng ý" 2026-12-09): số lượng cũng phân cách nghìn khi gõ — 1.500 · 1.500,5 (dấu phẩy = phần lẻ) */
const qtyShow = (v: number) => { const [a, b] = String(Math.abs(v)).split('.'); return (v < 0 ? '-' : '') + group(a) + (b ? ',' + b : ''); };
const show = (v: number | null, money: boolean) =>
  v == null || Number.isNaN(v) ? '' : money ? group(String(Math.round(v))) : qtyShow(v);
/* chữ số lượng đang gõ → có phân cách. typed = vừa gõ một dấu chấm (người dùng quen 2.5) → coi là dấu phẩy lẻ.
   Dán / điền cả chuỗi: dấu chấm trước đúng 3 số = phân cách nghìn (1.500), còn lại = lẻ (2.5) */
export function liveQty(t: string, typed: boolean | 'grp' = false) {
  t = t.replace(/[^\d.,]/g, '');
  if (typed === true) { const i = t.lastIndexOf('.'); t = t.slice(0, i) + ',' + t.slice(i + 1); }
  else if (!typed && !t.includes(',')) { const m = /\.(\d*)$/.exec(t); if (m && m[1].length !== 3) t = t.slice(0, m.index) + ',' + m[1]; }
  const c = t.indexOf(','), a = (c < 0 ? t : t.slice(0, c)).replace(/\D/g, ''), b = c < 0 ? null : t.slice(c + 1).replace(/\D/g, '');
  return (a ? group(a) : b != null ? '0' : '') + (b != null ? ',' + b : '');
}
export const parseQty = (s: string) => { const t = liveQty(s); return t === '' ? null : Number(t.replace(/\./g, '').replace(',', '.')); };
/* ô số lượng gõ tay (không dùng NumInput): chữ mới có phân cách; prev = chữ đang hiện */
export function qtyTxt(e: ChangeEvent<HTMLInputElement>, prev: string) {
  const t = e.target.value, one = t.length === prev.length + 1, typed = one && (e.nativeEvent as InputEvent).data === '.';
  return liveQty(t, typed || (one || t.length < prev.length ? 'grp' : false));
}
/* ô tiền gõ tay (không dùng NumInput): giữ chữ k / tr, còn lại phân cách nghìn */
export const liveMoney = (s: string) => (/[ktr]/i.test(s) ? s.replace(/[^\d.,ktrKTR]/g, '') : group(s.replace(/\D/g, '')));
/* TTN-1 câu 4: ô tiền hiểu 70k = 70.000 · 1,2tr / 1.2tr = 1.200.000 · 2tr5 = 2.500.000 · 1k2 = 1.200 */
const KT = /^([\d.,]*?)(k|tr|t)(\d*)$/;
export const parseMoney = (s: string) => {
  const t = s.toLowerCase().replace(/\s/g, ''), m = KT.exec(t);
  if (!m) return Number(t.replace(/\D/g, ''));
  const a = /[.,]\d{3}(?![\d])/.test(m[1]) ? m[1].replace(/[.,]/g, '') : m[1].replace(',', '.'), n = Number(a || '0') + (m[3] ? Number('0.' + m[3]) : 0); /* "1.500k": dấu chấm / phẩy trước đúng 3 số = phân cách nghìn */
  return Math.round(n * (m[2] === 'k' ? 1e3 : 1e6));
};
export const parseNum = (s: string, money: boolean) =>
  s.trim() === '' ? null : money ? parseMoney(s) : parseQty(s);

/* Ô số: tiền có phân cách nghìn và giữ con trỏ khi gõ; số lượng cho phép dấu phẩy thập phân.
   Giá trị chỉ được chốt khi rời ô hoặc Enter (onCommit); Esc trả về giá trị cũ. */
export function NumInput({ value, onCommit, money = false, live, sync, ...rest }: {
  value: number | null; onCommit: (v: number | null) => void; money?: boolean; live?: (v: number | null) => void; sync?: boolean;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState(show(value, money));
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const [tick, setTick] = useState(0); /* sync: chốt xong → vẽ lại theo giá trị thật (bên ngoài làm tròn / chặn về đúng số cũ, VD cỡ ra lẻ 0,5 → 1); chỉ cho ô lưu đồng bộ */
  const dirty = useRef(false); /* chỉ chốt khi người dùng đã gõ: giá trị đổi từ ngoài (VD Alt+G) không bị chữ cũ ghi đè */

  /* đang gõ dở thì không ghi đè; riêng ô live mà giá trị bị đổi từ ngoài (VD nút "Trả đủ", Alt+G) thì hiện theo giá trị mới */
  useEffect(() => {
    if (!dirty.current || document.activeElement !== ref.current || (live && parseNum(text, money) !== value)) { dirty.current = false; setText(show(value, money)); }
  }, [value, money, tick]);
  useEffect(() => {
    if (caret.current == null || !ref.current) return;
    /* đặt lại con trỏ sau đúng số chữ số đã có bên trái */
    let n = caret.current, i = 0;
    while (i < text.length && n > 0) { if (/[\d,]/.test(text[i])) n--; i++; }
    ref.current.setSelectionRange(i, i);
    caret.current = null;
  }, [text]);

  const commit = () => {
    if (!dirty.current) { setText(show(value, money)); return; }
    dirty.current = false;
    const v = parseNum(text, money);
    if (v !== value) { onCommit(v); if (sync) setTick((x) => x + 1); }
    setText(show(v ?? value, money));
  };
  return (
    <input ref={ref} {...rest} value={text} inputMode={money ? 'numeric' : 'decimal'} autoComplete="off"
      onChange={(e) => {
        let t = e.target.value;
        if (money && /[ktr]/i.test(t)) t = t.replace(/[^\d.,ktrKTR]/g, ''); /* đang gõ k / tr: giữ nguyên chữ, rời ô mới quy ra số */
        else if (money) {
          const pos = e.target.selectionStart ?? t.length;
          caret.current = t.slice(0, pos).replace(/\D/g, '').length;
          t = group(t.replace(/\D/g, ''));
        } else {
          const pos = e.target.selectionStart ?? t.length, ne = e.nativeEvent as InputEvent;
          const left = t.slice(0, pos), one = t.length === text.length + 1, typed = one && ne.data === '.' && left.endsWith('.');
          caret.current = left.replace(/\D/g, '').length + (left.includes(',') || typed ? 1 : 0);
          t = liveQty(t, typed || (one || t.length < text.length ? 'grp' : false)); /* gõ / xoá từng phím: dấu chấm có sẵn là phân cách; dán / điền cả chuỗi: đoán */
        }
        setText(t); dirty.current = true;
        live?.(parseNum(t, money));
      }}
      onFocus={(e) => { e.target.select(); rest.onFocus?.(e); }}
      onBlur={commit}
      onKeyDown={(e) => {
        /* Ctrl+Enter: chốt rồi để bộ phím chung bấm nút chính (KBD-01) */
        if (e.key === 'Enter') { if (!(e.ctrlKey || e.metaKey)) e.preventDefault(); commit(); }
        if (e.key === 'Escape' && text !== show(value, money)) { e.stopPropagation(); dirty.current = false; setText(show(value, money)); }
        rest.onKeyDown?.(e);
      }} />
  );
}
