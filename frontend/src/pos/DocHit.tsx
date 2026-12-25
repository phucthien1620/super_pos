/* MA-1 ("đồng ý" 2026-11-28, wireframe dot-1128.html MA-1): ô tìm POS nhận số phiếu theo tiền tố — HD, TH, BG, DH (ĐĐ / DD), PN, TN, DM, PT, PC,
   SC (kèm tem món SC…-2), PG (tem khách lấy sau → hộp Khách lấy hàng, LS-1), mã lô L0123·261125 (NG-1 → phiếu nhập gốc).
   Chỉ khi chữ gõ không trùng mã / mã vạch hàng nào (hàng luôn ưu tiên). Dòng "PHIẾU" trên lưới: tóm tắt từ máy chủ (books/find, quyền như Sổ chứng từ)
   · Enter = nút chính. Nhân viên ngoài: phiếu nhập đã nhập / thu-chi → báo, không mở. */
import { K } from '../ui/Modal';
import { useQuery } from '@tanstack/react-query';
import { api, MOCK } from '../lib/api';
import { fmt } from '../lib/pricing';
import type { BRow } from '../lib/books';
import type { Ship } from '../ship/ShipPage';
import { usePos } from './usePos';

export type DocK = 'HD' | 'TH' | 'BG' | 'DH' | 'PN' | 'TN' | 'DM' | 'PT' | 'PC' | 'SC' | 'PG' | 'L';
export type DocQ = { k: DocK; no: string; pn?: string };
const NAME: Record<DocK, string> = { HD: 'hoá đơn bán', TH: 'phiếu trả hàng', BG: 'báo giá', DH: 'đơn đặt', PN: 'phiếu nhập', TN: 'phiếu trả NCC', DM: 'đơn mua NCC',
  PT: 'phiếu thu', PC: 'phiếu chi', SC: 'phiếu sửa / BH', PG: 'phiếu giao', L: 'mã lô trên tem' };
const BOOK: DocK[] = ['HD', 'TH', 'BG', 'DH', 'PN', 'TN', 'PT', 'PC'];

/* "hd290" / "HD000290" / "đ14" (bộ gõ đổi dd → đ) / "SC31-2" / "L123·261125" → số chuẩn; không giống số phiếu → null */
export function docOf(q: string): DocQ | null {
  const s = q.trim().toUpperCase().replace(/\s+/g, '');
  const l = /^L0*(\d{1,6})(?:[·.\-_]\d{6})?$/.exec(s);
  if (l) return { k: 'L', no: 'L' + l[1].padStart(4, '0'), pn: 'PN' + l[1].padStart(6, '0') };
  const tm = /^T(\d{1,6})-(\d{1,8})$/.exec(s); /* OFF-1 số tạm in trên bill bán lúc mất kết nối */
  if (tm) return { k: 'HD', no: `T${+tm[1]}-${tm[2].padStart(4, '0')}` };
  const m = /^(HD|TH|BG|DH|ĐĐ|DD|Đ|PN|TN|DM|PT|PC|SC|PG)0*(\d{1,8})(-\d{1,3})?$/.exec(s);
  if (!m || (m[3] && m[1] !== 'SC')) return null;
  const k = (['ĐĐ', 'DD', 'Đ'].includes(m[1]) ? 'DH' : m[1]) as DocK;
  return { k, no: k + m[2].padStart(6, '0') + (m[3] ?? '') };
}

const sc0 = (no: string) => no.replace(/-\d+$/, '');
/* Mở đúng chỗ xử lý; a = nút phụ (ret: trả hàng · bill: lập bill) */
export function docGo(d: DocQ, a?: 'ret' | 'bill') {
  const h = (x: string) => { location.hash = x; };
  if (d.k === 'PG') { dispatchEvent(new CustomEvent('ls-scan', { detail: d.no })); return; }
  if (d.k === 'HD') return h((a === 'ret' ? '#/?tra=' : '#/?hd=') + d.no);
  if (d.k === 'BG' || d.k === 'DH') return h(a === 'bill' ? '#/?doc=' + d.no : '#/bao-gia?sel=' + d.no);
  if (d.k === 'SC') return h('#/dich-vu?sc=' + sc0(d.no));
  if (d.k === 'PN' || d.k === 'TN' || d.k === 'DM' || d.k === 'L') return h('#/mua-hang?no=' + (d.pn ?? d.no));
  h('#/so-chung-tu?q=' + d.no);
}

/* Nhân viên ngoài không mở (lộ giá nhập / quỹ): '' = được mở */
export function docDeny(d: DocQ, nv: boolean, rcNos: string[]) {
  if (!nv) return '';
  if (d.k === 'PT' || d.k === 'PC') return `Nhân viên ngoài không mở ${NAME[d.k]}`;
  if ((d.k === 'PN' || d.k === 'L') && !rcNos.includes(d.pn ?? d.no)) return 'Nhân viên ngoài không mở phiếu nhập đã nhập kho (có giá nhập)';
  return '';
}

const dm = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);

export function DocHit({ d, onDone }: { d: DocQ; onDone: () => void }) {
  const pos = usePos(), nv = pos.role === 'nv', deny = docDeny(d, nv, pos.pur.rc.map((r) => r.no));
  const bk = useQuery({ queryKey: ['bfind', d.no], enabled: !MOCK && !deny && BOOK.includes(d.k), staleTime: 15000, retry: false,
    queryFn: () => api.get<{ row: BRow | null; deny?: boolean }>('books/find?no=' + encodeURIComponent(d.no)) });
  const sh = useQuery({ queryKey: ['pgfind', d.no], enabled: !MOCK && d.k === 'PG', staleTime: 15000, retry: false, queryFn: () => api.get<Ship>('sales/ships?no=' + d.no) });
  const r = bk.data?.row, s = sh.data, no = bk.data?.deny ? 'Không có quyền xem phiếu này' : deny;
  const miss = (bk.isSuccess && !r && !bk.data?.deny) || sh.isError;
  const left = s ? (s.need ?? s.cod) : 0;
  const live = !!s && ['cho', 'dang', 'nop'].includes(s.st); /* GN-9: phiếu giao còn sống → hộp Người giao về */
  const main = d.k === 'PG' ? (s?.how === 'lay' && s.st === 'cho' ? (left ? 'Thu tiền & giao' : 'Giao tại quầy') : live ? 'Ghi đã giao · nộp tiền' : 'Mở Giao nhận')
    : d.k === 'HD' ? 'Xem' : d.k === 'SC' ? 'Mở phiếu' : d.k === 'L' ? 'Mở phiếu nhập gốc' : d.k === 'PN' ? 'Mở phiếu nhập' : 'Mở';
  const go = (a?: 'ret' | 'bill') => { onDone(); if (r && /^T\d/.test(d.no)) { docGo({ ...d, no: r.no }, a); return; } /* số tạm → số HĐ */ if (d.k === 'PG' && s && s.how !== 'lay' && !live) { location.hash = '#/giao-nhan?pg=' + s.no; return; } docGo(d, a); };
  return (
    <div className="mb-2 rounded-lg border border-primary/50 bg-primary/5 p-2 text-[12.5px]" data-testid="doc-hit" data-k={d.k}>
      <div className="text-[10.5px] font-bold tracking-wide text-muted">PHIẾU</div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-0 flex-[1_1_220px] break-words" data-testid="doc-sum"><b>{d.no}</b>{r && r.no !== d.no && <> = <b>{r.no}</b></>} · {/^T\d/.test(d.no) && !r ? 'số tạm' : NAME[d.k]}{d.k === 'L' && <> · phiếu nhập <b>{d.pn}</b></>}
          {r && <> · {r.who} · {dm(r.d)}{r.amt != null && <> · <b className="num">{fmt(Math.abs(r.amt))}</b></>} · {r.st}</>}
          {s && <> · {s.how === 'lay' ? 'tem khách lấy sau' : s.how === 'xe' ? 'gửi xe' : 'giao tận nơi'} · {s.st !== 'cho' ? (s.st === 'huy' ? 'đã huỷ' : 'đã giao') : left ? <b>Chưa TT {fmt(left)}</b> : <b>Đã thanh toán</b>}{s.slot ? ' · để ở ' + s.slot : ''}</>}
          {(bk.isFetching || sh.isFetching) && <span className="text-muted"> · đang tìm…</span>}
          {miss && <span className="text-danger font-semibold" data-testid="doc-miss"> · không thấy số phiếu này</span>}</span>
        {no ? <span className="text-danger font-semibold" role="alert" data-testid="doc-deny">{no}</span> : !miss && <span className="flex flex-wrap gap-1">
          <button type="button" className="btn sm pri max-sm:min-h-11" data-testid="doc-go" onClick={() => go()}>{main}<K>Enter</K></button>
          {d.k === 'HD' && <button type="button" className="btn sm max-sm:min-h-11" data-testid="doc-ret" onClick={() => go('ret')}>Trả hàng<span className="max-sm:hidden"> · Shift+Enter</span></button>}
          {(d.k === 'BG' || d.k === 'DH') && <button type="button" className="btn sm" onClick={() => go('bill')}>Lập bill</button>}</span>}
      </div>
    </div>
  );
}
