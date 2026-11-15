/* CN-1 (DUYỆT WIREFRAME cn-gn7.html; "đồng ý CN-1"): máy khác sửa → máy này tự tải lại trong ~3 giây, không F5.
   C1 số phiên bản từng mảng đi kèm mm/sync (lib/mm.ts hỏi 3 giây / lần) · C2 quay lại tab → hỏi ngay; mất kết nối → chip "Mất kết nối · đang thử lại"
   · C3 đang mở hộp (có thể đang gõ dở) → không tải đè, hiện "… vừa cập nhật · Tải lại (Alt+R)"; đóng hộp thì tự tải. */
import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, MOCK } from '../lib/api';
import { syncNow, useMm } from '../lib/mm';
import { custPull, prodPull, type CashSrv, type PurSrv, type Sales } from '../lib/sync';
import type { Customer, Product } from '../lib/types';
import type { Doc } from '../lib/docs';
import { usePos } from './usePos';

/* dữ liệu ít đổi / tải nặng: không tải lại theo mảng ('catalog' = gói đăng nhập, tải lại sẽ ghi đè mọi thứ) */
const SKIP = new Set(['catalog', 'users', 'staff', 'me-perms', 'backup', 'backups', 'photo-cfg', 'print', 'sd-cat', 'rst']);
const NAME: Record<string, string> = { sc: 'Bảo hành / Sửa chữa', gn: 'Giao nhận', hd: 'Hoá đơn', hang: 'Hàng hoá / tồn', quy: 'Sổ quỹ', mua: 'Mua hàng', bg: 'Báo giá' };
const modalOpen = () => !!document.querySelector('[data-modal]');

export function LiveHost() {
  const pos = usePos(), st = useMm(), qc = useQueryClient();
  const seen = useRef<Record<string, number> | null>(null), at = useRef(''), [wait, setWait] = useState<{ ks: Set<string>; by: string } | null>(null);
  const [lost, setLost] = useState(false), okOnce = useRef(false);
  const apply = async (ks: Set<string>) => {
    void qc.invalidateQueries({ predicate: (q) => !SKIP.has(String(q.queryKey[0])) });
    const t = at.current, s = encodeURIComponent(t);
    at.current = st.now ?? t;
    try {
      if (ks.has('hang') && t) prodPull(await api.get<Product[]>('catalog/products?since=' + s));
      if (ks.has('hd') && t) { const [r, cs] = await Promise.all([api.get<Sales>('sales/invoices?since=' + s), api.get<Customer[]>('sales/customers')]); custPull(cs); pos.liveSales(r.invoices, r.rets); }
      if (ks.has('quy')) pos.loadCash(await api.get<CashSrv>('cash'));
      if (ks.has('mua')) pos.purLoad(await api.get<PurSrv>('purchase'));
      if (ks.has('bg')) pos.loadDocs(await api.get<Doc[]>('docs'));
    } catch { at.current = t; /* lần sau tải lại từ mốc cũ */ }
  };
  useEffect(() => {
    if (MOCK) return;
    if (!st.ok) { if (okOnce.current) setLost(true); return; }
    okOnce.current = true; setLost(false);
    const v = st.ver ?? {};
    if (!seen.current) { seen.current = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x[0]])); at.current = st.now ?? ''; return; }
    const ch = Object.keys(v).filter((k) => v[k][0] !== seen.current![k]);
    for (const k of ch) seen.current[k] = v[k][0];
    const ks = new Set([...(wait?.ks ?? []), ...ch]);
    if (!ks.size) return;
    if (modalOpen()) { if (ch.length) setWait({ ks, by: v[ch[0]][1] || wait?.by || '' }); return; }
    setWait(null); void apply(ks);
  }, [st]); // eslint-disable-line react-hooks/exhaustive-deps
  /* C2: quay lại tab / mở máy lên → hỏi ngay */
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') void syncNow(); }; document.addEventListener('visibilitychange', f); window.addEventListener('online', f); /* L6: có mạng lại → hỏi ngay */
    return () => { document.removeEventListener('visibilitychange', f); window.removeEventListener('online', f); }; }, []);
  const now = () => { if (!wait) return; const ks = wait.ks; setWait(null); void apply(ks); };
  useEffect(() => {
    if (!wait) return;
    const f = (e: KeyboardEvent) => { if (e.altKey && e.key.toLowerCase() === 'r') { e.preventDefault(); e.stopPropagation(); now(); } };
    window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lost && !wait) return null;
  /* LB-1: chip "Tải lại" chỉ hiện khi đang mở hộp. Điện thoại: hộp chiếm cả màn, nằm dưới sẽ che nút của hộp → đưa lên thanh tiêu đề (cạnh nút Đóng), một dòng */
  return <>
    {lost && <div className="fixed left-2 bottom-2 max-lg:bottom-[76px] z-[60] max-w-[calc(100vw-16px)]" role="status">
      <span className="tag warn !h-auto py-1" data-testid="live-lost"><WifiOff className="!size-3.5" />Mất kết nối · đang thử lại</span></div>}
    {wait && <div className={`fixed z-[60] left-2 bottom-2 ${lost ? 'lg:bottom-11' : ''} max-lg:left-auto max-lg:bottom-auto max-lg:top-2 max-lg:right-12 max-w-[calc(100vw-16px)] max-lg:max-w-[calc(100vw-64px)]`} role="status">
      <button className="tag solid cursor-pointer !h-auto py-1 text-left !whitespace-normal max-lg:!whitespace-nowrap max-w-full" data-testid="live-wait" onClick={now}>
        <RefreshCw className="!size-3.5 flex-none" /><span className="min-w-0 max-lg:truncate">{[...wait.ks].map((k) => NAME[k] ?? k).join(', ')} vừa được {wait.by || 'máy khác'} cập nhật · Tải lại (Alt+R)</span></button></div>}
  </>;
}
