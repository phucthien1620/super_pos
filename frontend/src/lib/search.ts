/* Tìm kiếm linh hoạt dùng chung (chuyển từ App.match): không phân biệt hoa/thường và dấu, đảo từ vẫn khớp, SĐT khớp theo chữ số */
/* PERF-1: nhớ kết quả (20.000 mã × mỗi phím gõ = chuẩn hoá lại cùng một chuỗi); đầy thì xoá làm lại */
const NC = new Map<string, string>(), DG = new Map<string, string>();
const memo = (m: Map<string, string>, k: string, f: (k: string) => string) => { let r = m.get(k); if (r === undefined) { if (m.size > 200000) m.clear(); r = f(k); m.set(k, r); } return r; };
export const norm = (s: string) =>
  memo(NC, s || '', (x) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase());

export const tokens = (q: string) => norm(q).trim().split(/\s+/).filter(Boolean);

export function match(q: string, text: string) {
  const toks = tokens(q);
  if (!toks.length) return true;
  const h = norm(text);
  return toks.every((t) => h.includes(t) || (/^\d+$/.test(t) && memo(DG, h, (x) => x.replace(/\D/g, '')).includes(t)));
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
export const byRank = <T,>(q: string, list: T[], name: (x: T) => string, text: (x: T) => string) =>
  list.map((x) => ({ x, r: rank(q, name(x), text(x)) })).sort((a, b) => a.r - b.r || VI.compare(name(a.x), name(b.x))).map((y) => y.x);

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
