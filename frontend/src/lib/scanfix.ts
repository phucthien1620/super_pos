/* Sửa lỗi quét mã khi đang bật bộ gõ tiếng Việt (người dùng 2026-11-22, Linux + Windows): máy quét "gõ phím" rất nhanh nên bộ gõ đổi chữ
   ("DD01" → "Đ01", Telex "AS1" → "Á1", VNI "A1B" → "ÁB"). Một chỗ chung cho mọi ô nhập: nghe phím ở pha capture; chuỗi phím nhanh (máy quét) kết thúc
   bằng Enter mà chữ trong ô có dấu → thay bằng mã gốc rồi mới cho Enter chạy (ô tìm POS, Kiểm kho, Hàng hoá, Nhập hàng… không phải sửa riêng).
   Mã gốc: (1) phím vật lý (e.code, bộ gõ kiểu soạn chữ như ibus / bộ gõ Windows vẫn báo đủ phím) · (2) bộ gõ nuốt phím (Unikey / EVKey) → đoán ngược Telex / VNI,
   chỉ thay khi ra đúng mã có trong danh mục (gõ nhanh chữ có dấu rồi Enter không bị đổi). Người gõ tay (chậm hơn 40 ms / phím) không bị đụng. */
import { catVer, products } from '../data/mock';
import { catItems } from './scanq';

const GAP = 40, MIN = 4;
const SYM: Record<string, [string, string]> = {
  Minus: ['-', '_'], Equal: ['=', '+'], Period: ['.', '>'], Comma: [',', '<'], Slash: ['/', '?'], Semicolon: [';', ':'], Quote: ["'", '"'], BracketLeft: ['[', '{'], BracketRight: [']', '}'],
  Backslash: ['\\', '|'], Backquote: ['`', '~'], Space: [' ', ' '], NumpadDecimal: ['.', '.'], NumpadSubtract: ['-', '-'], NumpadAdd: ['+', '+'], NumpadMultiply: ['*', '*'], NumpadDivide: ['/', '/'],
};
const DSH = ')!@#$%^&*(';
/* phím vật lý → chữ theo bàn phím Mỹ (máy quét gửi theo bố cục này) */
export function keyChar(code: string, shift: boolean, caps = false): string | null {
  let m = /^Key([A-Z])$/.exec(code); if (m) return shift !== caps ? m[1] : m[1].toLowerCase();
  m = /^Digit(\d)$/.exec(code); if (m) return shift ? DSH[+m[1]] : m[1];
  m = /^Numpad(\d)$/.exec(code); if (m) return m[1];
  const s = SYM[code]; return s ? s[shift ? 1 : 0] : null;
}

/* đoán ngược chữ có dấu về phím đã gõ: Telex (aa ee oo aw ow uw / w, dd, s f r x j) và VNI (6 8 7 9, 1–5); dấu thanh ngay sau nguyên âm hoặc cuối từ */
const SHAPE: Record<string, [string, string]> = { '̂': ['=', '6'] /* â ê ô: Telex lặp chữ */, '̆': ['w', '8'], '̛': ['w', '7'] };
const TONE: Record<string, [string, string]> = { '́': ['s', '1'], '̀': ['f', '2'], '̉': ['r', '3'], '̃': ['x', '4'], '̣': ['j', '5'] };
const cs = (k: string, up: boolean) => (up ? k.toUpperCase() : k);
export function deIme(s: string): string[] {
  const out = new Set<string>();
  for (const vni of [false, true]) for (const atEnd of [false, true]) for (const bareW of vni ? [false] : [false, true]) {
    let r = '', tone = '';
    const flush = () => { r += tone; tone = ''; };
    for (const ch0 of s.normalize('NFD').match(/[^̀-ͯ][̀-ͯ]*/g) ?? []) {
      const b = ch0[0], up = b !== b.toLowerCase(), marks = ch0.slice(1);
      if (!/[A-Za-zĐđ]/.test(b)) { flush(); r += ch0; continue; }
      if (b === 'đ' || b === 'Đ') { r += cs('d', up) + cs(vni ? '9' : 'd', up); continue; }
      let shape = '', t = '';
      for (const m of marks) { if (SHAPE[m]) shape = SHAPE[m][vni ? 1 : 0]; else if (TONE[m]) t = cs(TONE[m][vni ? 1 : 0], up); }
      if (!vni && bareW && marks.includes('̛') && b.toLowerCase() === 'u') r += cs('w', up);
      else r += b + (shape === '=' ? b : shape ? cs(shape, up) : '');
      if (t) { if (atEnd) tone = t; else r += t; }
    }
    flush(); out.add(r);
  }
  out.delete(s);
  return [...out];
}

/* mã có trong danh mục (hoa), làm lại khi danh mục đổi */
let kv = -1, known = new Set<string>();
const codes = () => {
  if (kv !== catVer()) { kv = catVer(); known = new Set(catItems(products).flatMap((it) => it.codes.map((c) => c.trim().toUpperCase()))); }
  return known;
};
const ascii = (s: string) => /^[\x20-\x7e]*$/.test(s);
const bare = (s: string) => s.replace(/^\d+(?:[.,]\d+)?\s*\*\s*/, '').trim().toUpperCase(); /* "2*mã" ở ô tìm POS */
/* chọn mã gốc: chỉ khi khớp mã có trong danh mục (phím vật lý trước, rồi đoán Telex / VNI); không khớp → null, giữ nguyên chữ
   (người gõ nhanh chữ có dấu rồi Enter, VD lý do "ngừng giao", không bị đổi) */
export function pick(keys: string, val: string, has: (c: string) => boolean = (c) => codes().has(c)) {
  return [keys, ...deIme(val)].find((c) => c && ascii(c) && has(bare(c))) ?? null;
}

const setVal = (t: HTMLInputElement, v: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(t, v);
  t.dispatchEvent(new Event('input', { bubbles: true }));
};
let buf = '', last = 0, start = '', el: EventTarget | null = null, again = false;
function onKey(e: KeyboardEvent) {
  if (again) return;
  const t = e.target;
  if (!(t instanceof HTMLInputElement) || !/^(text|search|tel|)$/.test(t.type)) { buf = ''; return; }
  if (e.code === 'Enter' || e.code === 'NumpadEnter') {
    const ok = t === el && buf.length >= MIN && e.timeStamp - last < GAP * 3, keys = buf; buf = ''; el = null;
    const val = t.value.startsWith(start) ? t.value.slice(start.length) : t.value;
    if (!ok || ascii(val)) return; /* không phải máy quét, hoặc bộ gõ không đụng tới */
    const s0 = start, fix = pick(keys, val);
    if (fix == null) return; /* không ra mã nào trong danh mục: để nguyên */
    e.preventDefault(); e.stopImmediatePropagation();
    setTimeout(() => { /* chờ bộ gõ chốt chữ đang soạn rồi mới ghi đè */
      setVal(t, s0 + fix);
      setTimeout(() => { again = true; try { t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })); } finally { again = false; } }, 0);
    }, 30);
    return;
  }
  if (!e.code || /^(Shift|Backspace|Process)/.test(e.code)) return; /* phím bộ gõ tự gửi (Unikey: xoá lùi + chữ có dấu, không có mã phím) */
  const ch = keyChar(e.code, e.shiftKey, e.getModifierState?.('CapsLock') ?? false);
  if (ch == null || e.ctrlKey || e.altKey || e.metaKey) { buf = ''; return; }
  if (t !== el || e.timeStamp - last > GAP) { buf = ''; el = t; start = t.value; }
  buf += ch; last = e.timeStamp;
}
let on = false;
export function installScanFix() { if (!on) { on = true; addEventListener('keydown', onKey, true); } }
