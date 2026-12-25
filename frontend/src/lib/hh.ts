/* MHH-1 B2 (wireframe mhh-1.html): hưởng người mua hộ / giới thiệu của bill đang bán — máy chủ tính (một nguồn với lúc lưu HĐ, sales/hhr.py).
   Chỉ gọi khi bill có người mua hộ / giới thiệu; chờ 300 ms sau lần sửa cuối (gõ số lượng / giá không gọi liên tục), giữ số cũ trong lúc chờ. */
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, MOCK } from './api';
import { calc, groupOf } from './pricing';
import type { Bill } from './types';

export type HhLine = { b?: [number, number]; r?: [number, number] };
export type HhQ = { how: 'sau' | 'ngay'; b?: number; r?: number; lines?: HhLine[]; raised?: number[] };

export const hhBody = (b: Bill, now = false) => {
  const g = groupOf(b);
  const hhp: Record<string, number> = {};
  b.lines.forEach((l, i) => { if (l.hhp != null) hhp[i] = l.hhp; });
  return { cid: b.cust.id, buyer: b.buyer?.id, ref: b.ref?.id, discount: b.discount, lines: b.lines.map((l) => ({ pid: l.pid, total: calc(l, g).total })), hhp, ...(now ? { now: true } : {}) };
};

/* % chung khi mọi dòng cùng % (để ghi "HH 5% · …"), không thì null */
export const onePct = (q: HhQ | undefined, k: 'b' | 'r') => { const ps = new Set((q?.lines ?? []).map((x) => x[k]?.[0] ?? 0)); return ps.size === 1 ? [...ps][0] : null; };

export function useHh(b: Bill, now = false) {
  const on = !MOCK && !!(b.buyer || b.ref) && b.lines.length > 0, body = on ? JSON.stringify(hhBody(b, now)) : '';
  const [key, setKey] = useState(body);
  useEffect(() => { if (body === key) return; const t = setTimeout(() => setKey(body), 300); return () => clearTimeout(t); }, [body, key]);
  return useQuery({ queryKey: ['hhq', key], enabled: on && !!key, placeholderData: (p) => p, staleTime: 30000, queryFn: () => api.post<HhQ>('sales/hh/quote', JSON.parse(key)) });
}
