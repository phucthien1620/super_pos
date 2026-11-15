/* HH-7 hàng đi kèm: liên kết hai chiều (máy chủ catalog/pics.py), danh sách nạp cùng danh mục (data/mock links).
   Ở POS bỏ hàng Ngừng bán / Lưu trữ / chờ duyệt / hàng tạm / không bán ở POS; ở hồ sơ hàng hiện đủ (kèm chữ trạng thái). */
import { links, products } from '../data/mock';
import { api, MOCK } from './api';
import type { Link, Product } from './types';

export interface Mate { l: Link; p: Product; v: string; lab: string; side: 'la' | 'lb' }
const SELL = (p: Product) => (p.st ?? 'ban') === 'ban' && !p.nopos;
export function kemOf(pid: string, pos = false): Mate[] {
  const out: Mate[] = [];
  for (const l of links) {
    const me = l.a === pid ? 'a' : l.b === pid ? 'b' : '';
    if (!me) continue;
    const oid = me === 'a' ? l.b : l.a, p = products.find((x) => x.id === oid);
    if (!p || (pos && !SELL(p))) continue;
    out.push({ l, p, v: me === 'a' ? l.bv : l.av, lab: me === 'a' ? l.la : l.lb, side: me === 'a' ? 'la' : 'lb' });
  }
  return out;
}
const put = (ls: Link[]) => { links.splice(0, links.length, ...ls); };
export async function linkAdd(a: string, b: string, bv = '') {
  if (MOCK) { links.push({ id: Date.now(), a, av: '', b, bv, la: '', lb: '' }); return; }
  put((await api.post<{ links: Link[] }>('catalog/links', { a, b, bv })).links);
}
export async function linkLab(l: Link, side: 'la' | 'lb', v: string) {
  if (MOCK) { l[side] = v; return; }
  put(await api.put<Link[]>('catalog/links/' + l.id, { [side]: v }));
}
export async function linkDel(l: Link) {
  if (MOCK) { links.splice(links.indexOf(l), 1); return; }
  put(await api.del<Link[]>('catalog/links/' + l.id));
}
