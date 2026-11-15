import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';

const group = (digits: string) => digits.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const show = (v: number | null, money: boolean) =>
  v == null || Number.isNaN(v) ? '' : money ? group(String(Math.round(v))) : String(v).replace('.', ',');
export const parseNum = (s: string, money: boolean) =>
  s.trim() === '' ? null : money ? Number(s.replace(/\D/g, '')) : Number(s.replace(/\s/g, '').replace(',', '.'));

/* Ô số: tiền có phân cách nghìn và giữ con trỏ khi gõ; số lượng cho phép dấu phẩy thập phân.
   Giá trị chỉ được chốt khi rời ô hoặc Enter (onCommit); Esc trả về giá trị cũ. */
export function NumInput({ value, onCommit, money = false, live, ...rest }: {
  value: number | null; onCommit: (v: number | null) => void; money?: boolean; live?: (v: number | null) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState(show(value, money));
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const dirty = useRef(false); /* chỉ chốt khi người dùng đã gõ: giá trị đổi từ ngoài (VD Alt+G) không bị chữ cũ ghi đè */

  /* đang gõ dở thì không ghi đè; riêng ô live mà giá trị bị đổi từ ngoài (VD nút "Trả đủ", Alt+G) thì hiện theo giá trị mới */
  useEffect(() => {
    if (!dirty.current || document.activeElement !== ref.current || (live && parseNum(text, money) !== value)) { dirty.current = false; setText(show(value, money)); }
  }, [value, money]);
  useEffect(() => {
    if (caret.current == null || !ref.current) return;
    /* đặt lại con trỏ sau đúng số chữ số đã có bên trái */
    let n = caret.current, i = 0;
    while (i < text.length && n > 0) { if (/\d/.test(text[i])) n--; i++; }
    ref.current.setSelectionRange(i, i);
    caret.current = null;
  }, [text]);

  const commit = () => {
    if (!dirty.current) { setText(show(value, money)); return; }
    dirty.current = false;
    const v = parseNum(text, money);
    if (v !== value) onCommit(v);
    setText(show(v ?? value, money));
  };
  return (
    <input ref={ref} {...rest} value={text} inputMode={money ? 'numeric' : 'decimal'} autoComplete="off"
      onChange={(e) => {
        let t = e.target.value;
        if (money) {
          const pos = e.target.selectionStart ?? t.length;
          caret.current = t.slice(0, pos).replace(/\D/g, '').length;
          t = group(t.replace(/\D/g, ''));
        } else t = t.replace(/[^\d.,]/g, '');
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
