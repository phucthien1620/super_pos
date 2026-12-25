/* Tìm kiếm linh hoạt dùng chung (chuyển từ App.match): không phân biệt hoa/thường và dấu, đảo từ vẫn khớp, SĐT khớp theo chữ số */
/* PERF-1: nhớ kết quả (20.000 mã × mỗi phím gõ = chuẩn hoá lại cùng một chuỗi); đầy thì xoá làm lại */
const NC = new Map<string, string>(), DG = new Map<string, string>();
const memo = (m: Map<string, string>, k: string, f: (k: string) => string) => { let r = m.get(k); if (r === undefined) { if (m.size > 200000) m.clear(); r = f(k); m.set(k, r); } return r; };
export const normRaw = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase(); /* không nhớ: chỗ tự giữ kết quả (ô Combo) */
export const norm = (s: string) => memo(NC, s || '', normRaw);

export const tokens = (q: string) => norm(q).trim().split(/\s+/).filter(Boolean);

/* QVN-1 (người dùng 2026-11-25: quét "VCHL-WS207" ra "VCHL-Ứ207"): máy quét gõ phím như bàn phím, bộ gõ tiếng Việt đang bật đổi W → Ư, S → dấu sắc.
   unVn: dịch ngược chữ có dấu về phím đã gõ (Telex · VNI; dấu ngay sau nguyên âm hoặc cuối cụm chữ; Ư = W | UW). [0] = khả năng cao nhất.
   Chuỗi không dấu → [s]. Mã vạch / mã hàng không bao giờ có dấu nên thử các bản này để khớp mã. */
const TN: Record<string, [string, string]> = { '\u0301': ['s', '1'], '\u0300': ['f', '2'], '\u0309': ['r', '3'], '\u0303': ['x', '4'], '\u0323': ['j', '5'] };
export function unVn(s: string): string[] {
  if (!/[^\x00-\x7f]/.test(s)) return [s];
  const out: string[] = [];
  for (const vni of [false, true]) for (const end of [false, true]) {
    let acc = [''], pend = '';
    const flush = () => { if (pend) { acc = acc.map((a) => a + pend); pend = ''; } };
    for (const ch of s) {
      const d = ch.normalize('NFD'), b = d[0], up = b !== b.toLowerCase(), k = (x: string) => (up ? x.toUpperCase() : x.toLowerCase());
      let opts: string[];
      if (ch === 'Đ' || ch === 'đ') opts = [k(vni ? 'd9' : 'dd')];
      else if (d.length === 1) { if (!/[a-z]/i.test(ch)) flush(); opts = [ch]; }
      else {
        let mod = '', tone = '', horn = false;
        for (const m of d.slice(1)) { if (TN[m]) tone = k(TN[m][vni ? 1 : 0]); else if (m === '\u0302') mod = vni ? '6' : b; else if (m === '\u0306') mod = vni ? '8' : k('w'); else if (m === '\u031b') { mod = vni ? '7' : k('w'); horn = true; } }
        const core = !vni && horn && /u/i.test(b) ? [k('w'), b + mod] : [b + mod];
        if (end) { opts = core; if (tone) pend = tone; } else opts = core.map((c) => c + tone);
      }
      acc = acc.flatMap((a) => opts.map((o) => a + o)).slice(0, 8);
    }
    flush();
    for (const a of acc) if (!out.includes(a)) out.push(a);
  }
  return out.slice(0, 12);
}
const VA = new Map<string, string[]>();
const vnAlt = (q: string) => { let v = VA.get(q); if (!v) { v = unVn(q).filter((x) => x !== q); if (VA.size > 300) VA.clear(); VA.set(q, v); } return v; };
export function match(q: string, text: string) {
  const toks = tokens(q);
  if (!toks.length) return true;
  const h = norm(text), hit = (ts: string[]) => ts.every((t) => h.includes(t) || (/^\d+$/.test(t) && memo(DG, h, (x) => x.replace(/\D/g, '')).includes(t)));
  return hit(toks) || (/[^\x00-\x7f]/.test(q) && vnAlt(q).some((a) => hit(tokens(a)))); /* QVN-1 */
}

/* Các từ xuất hiện đúng thứ tự gõ thì xếp trước */
export function inOrder(q: string, text: string) {
  const h = norm(text);
  let pos = 0;
  for (const t of tokens(q)) {
    const k = h.indexOf(t, pos);
    if (k < 0) return false;
    pos = k + t.length;
  }
  return true;
}

/* SCH-03: thứ hạng kết quả (nhỏ xếp trước): tên bắt đầu bằng cả cụm gõ → tên bắt đầu bằng từ đầu tiên → các từ đúng thứ tự gõ → còn lại */
export function rank(q: string, name: string, text: string) {
  const n = norm(name), t = tokens(q), all = t.join(' ');
  return n.startsWith(all) ? 0 : t[0] && n.startsWith(t[0]) ? 1 : inOrder(q, text) ? 2 : 3;
}
const VI = new Intl.Collator('vi', { numeric: true }); /* PERF-1: localeCompare tạo bộ so sánh mỗi lần → chậm khi xếp hàng nghìn kết quả */
export const viCmp = (a: string, b: string) => VI.compare(a, b);
/* up (UT-1 C3): cùng mức khớp thì hàng được đẩy (cờ ưu tiên bán) lên trước; khớp tốt hơn vẫn đứng đầu */
export const byRank = <T,>(q: string, list: T[], name: (x: T) => string, text: (x: T) => string, up?: (x: T) => boolean) =>
  list.map((x) => ({ x, r: rank(q, name(x), text(x)) * 2 + (up && !up(x) ? 1 : 0) })).sort((a, b) => a.r - b.r || VI.compare(name(a.x), name(b.x))).map((y) => y.x);

/* GRD-07: nhóm khớp giữ cả nhánh con; nhóm cha giữ lại (chỉ còn nhánh khớp) để biết vị trí */
export function filterTree<T extends { name: string; children?: T[] }>(list: T[], q: string): T[] {
  if (!q.trim()) return list;
  return list.flatMap((c) => {
    if (match(q, c.name)) return [c];
    const ch = filterTree(c.children ?? [], q);
    return ch.length ? [{ ...c, children: ch }] : [];
  });
}

/* SCH-02: "5*tên", "2,5*...", "2 bịch*..." → { qty, unit, q }; số lượng chỉ đặt trước dấu * */
export function qtyQ(s: string) {
  if (/^\s*\d+(?:[.,]\d+)?(?:\*\d+(?:[.,]\d+)?){2,}\s*$/.test(s || '')) return null; /* TK-1: 10*30*6 là kích thước, không phải SL 10 */
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*([^*\d][^*]*?)?\s*\*\s*(.*)$/.exec(s || '');
  return m ? { qty: parseFloat(m[1].replace(',', '.')), unit: (m[2] || '').trim(), q: m[3] } : null;
}
