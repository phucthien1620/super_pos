/* POS-21 ("duyệt POS-21 code thẳng" 2026-12-17; đề xuất tối ưu "POS-4"): dải Nhắc đầu giỏ — mỗi loại cảnh báo một dòng + nút làm ngay.
   Đỏ = chặn THANH TOÁN (cùng lý do payBlock), cam = chỉ nhắc. Hiện 3 dòng (điện thoại 2), còn lại gập "+ n nhắc khác". Dấu trên từng dòng hàng giữ nguyên. */
import { sure } from '../ui/Sure';
import { CircleAlert, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { calc, fmt, groupOf, ruleTxt, totals } from '../lib/pricing';
import type { Bill } from '../lib/types';
import { chkNeed } from '../lib/chk';
import { notesFor, pickChanged, usePos } from './usePos';
import { noteMatch } from '../lib/variant';
import { useMq } from '../ui/useMq';

type Lv = 'bad' | 'warn';
export interface NhLn { k: string; lv: Lv; t: string; keys: number[]; q: string }

/* các loại nhắc theo dòng hàng: keys = dòng cần tới, q = ô / nút cần đặt con trỏ trong dòng đó */
export function nhacLines(b: Bill): NhLn[] {
  const g = groupOf(b), cs = b.lines.map((l) => [l, calc(l, g)] as const);
  const ks = (f: (x: (typeof cs)[number]) => boolean) => cs.filter(f).map(([l]) => l.key);
  const un = notesFor(b).filter((x) => x.n.level === 'warn' && !x.read);
  const rows: [string, Lv, (n: number) => string, number[], string, number?][] = [
    ['nop', 'bad', (n) => `${n} dòng chưa có giá`, ks(([, r]) => !!r.nop), '[aria-label="Đơn giá"]'],
    ['gk', 'bad', (n) => `${n} dòng sửa ngoài chưa có giá khách`, ks(([l]) => !!l.gk), 'input[id^="gk-"]'],
    ['wait', 'bad', (n) => `${n} dòng chờ duyệt từ xa`, ks(([l]) => !!l.req), '[data-testid=ln-req] button'],
    ['below', 'bad', (n) => `${n} dòng dưới giá sàn chưa duyệt`, ks(([l, r]) => r.below && !l.approved && !l.req), '.alert.bad button'],
    ['note', 'bad', (n) => `${n} cảnh báo ghi chú chưa đọc`, ks(([l]) => un.some((x) => noteMatch(x.n, l))), '[data-testid=ln-read]', un.length],
    ['fb', 'warn', (n) => `${n} dòng chưa có giá ${g} → đang tính giá lẻ`, ks(([, r]) => !!ruleTxt(r.rule, g, r.fb).warn), '[aria-label="Đơn giá"]'],
  ];
  return rows.filter(([, , , keys, , n]) => (n ?? keys.length) > 0).map(([k, lv, t, keys, q, n]) => ({ k, lv, t: t(n ?? keys.length), keys, q }));
}

const flash = (el: Element) => { el.classList.remove('cl-new'); void (el as HTMLElement).offsetWidth; el.classList.add('cl-new'); setTimeout(() => el.classList.remove('cl-new'), 1300); };
/* F9 / nút cuối giỏ khi còn việc: cuộn tới dải, nháy, con trỏ vào nút dòng đỏ đầu tiên */
export function nhacGo() {
  const el = document.querySelector<HTMLElement>('[data-testid=nhac]'); if (!el) return false;
  el.scrollIntoView({ block: 'nearest' }); flash(el);
  (el.querySelector<HTMLElement>('[data-lv=bad] button') ?? el.querySelector<HTMLElement>('button'))?.focus();
  return true;
}

interface Row { k: string; lv: Lv; t: ReactNode; act: string; run: () => void; tid?: string; aid?: string; title?: string }
export function Nhac({ goLine, onChk, onDebt, onPick }: { goLine: (key: number, q: string) => void; onChk?: () => void; onDebt: (cid: string) => void; onPick: () => void }) {
  const pos = usePos(), cap = useMq('(max-width: 639px)') ? 2 : 3 /* điện thoại 2 dòng ("giảm xuống còn 2 dòng" 2026-12-17) */, b = pos.bill, c = b.cust, [at, setAt] = useState<Record<string, number>>({}), [all, setAll] = useState(false);
  useEffect(() => { setAt({}); setAll(false); }, [b.id]);
  const tr = (n: number) => (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
  const rows: Row[] = [];
  if (chkNeed(b) && onChk) rows.push({ k: 'chk', lv: 'bad', t: 'Chưa đối chiếu soạn', act: 'Đối chiếu soạn', run: onChk });
  for (const x of nhacLines(b)) rows.push({ k: x.k, lv: x.lv, t: x.t, act: x.keys.length > 1 ? `Tới dòng ${(at[x.k] ?? 0) % x.keys.length + 1}/${x.keys.length}` : 'Tới dòng',
    run: () => { const i = (at[x.k] ?? 0) % x.keys.length; goLine(x.keys[i], x.q); setAt((o) => ({ ...o, [x.k]: i + 1 })); } });
  if (c.type !== 'walk' && c.debt > 0 && c.debt >= c.limit) rows.push({ k: 'debt', lv: 'warn', t: `Khách nợ tới hạn mức ${tr(c.debt)}/${tr(c.limit)}tr`, act: 'Thu nợ', run: () => onDebt(c.id), title: 'Chi tiết nợ, thu nợ khách này (Alt+D)' });
  if (b.pick && pickChanged(b)) rows.push({ k: 'pick', lv: 'warn', t: `Đã đổi sau khi in soạn ${b.pick.at}`, act: 'In bổ sung', run: onPick, tid: 'c-pick', title: 'In phiếu soạn bổ sung (chỉ phần đổi)' });
  if (b.src?.exp) { const no = b.src.no; rows.push({ k: 'bq', lv: 'warn', t: `Báo giá ${no} hết hạn · giá đã tính lại`, act: 'Xem', run: () => { location.hash = '#/bao-gia?sel=' + no; } }); }
  if (b.given0) { const g = b.given0.cash, d = g - totals(b).grand; /* PKH-1 W5: tiền khách đã đưa trên quầy (chưa vào sổ quỹ) */
    rows.push({ k: 'cash', lv: 'warn', tid: 'c-cash', aid: 'c-cash-x', title: 'Đã trả lại tiền cho khách (bỏ ghi nhớ)', act: 'Đã trả lại',
      t: <><b>₫ Đã đưa {d === 0 ? 'đủ' : fmt(g)}</b>{d !== 0 && <span className="num" data-testid="c-cash-d"> · {d > 0 ? <>chưa thối <b>{fmt(d)}</b></> : <>còn thiếu <b>{fmt(-d)}</b></>}</span>}</>,
      run: () => { const c0 = pos.cur; void sure(`Đã trả lại ${fmt(g)}đ cho khách?`, { d: 'Máy bỏ ghi nhớ tiền khách đã đưa ở bill này.', ok: 'Đã trả lại' }).then((y) => { if (y && pos.cur === c0) pos.edit((x) => { x.given0 = undefined; }); }); } });
  }
  if (!rows.length) return null;
  rows.sort((a, z) => (a.lv === z.lv ? 0 : a.lv === 'bad' ? -1 : 1));
  const shown = all ? rows : rows.slice(0, cap), more = rows.length - shown.length;
  return <div className="mt-2 flex flex-col gap-1 rounded-md" role="region" aria-label="Nhắc" data-testid="nhac">
    {shown.map((r) => <div key={r.k} className={`alert ${r.lv} !items-center !text-[12.5px] !py-1`} data-lv={r.lv} data-nk={r.k} data-testid={r.tid}>
      {r.lv === 'bad' ? <TriangleAlert /> : <CircleAlert />}
      <span className="flex-1 min-w-0 [overflow-wrap:anywhere] text-fg">{r.t}</span>
      <button type="button" className="btn sm flex-none max-sm:min-h-11" id={r.aid} data-testid="nhac-go" title={r.title} onClick={r.run}>{r.act}</button>
    </div>)}
    {(more > 0 || all) && rows.length > cap && <button type="button" className="btn sm ghost self-start max-sm:min-h-11" data-testid="nhac-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Thu gọn ▴' : `+ ${more} nhắc khác ▾`}</button>}
  </div>;
}
