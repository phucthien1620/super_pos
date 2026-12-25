/* HT-2 đợt 1 ("đồng ý" 2026-11-30, wireframe ht-2.html W1 / W6): khung chung mọi trang Hệ thống — đầu trang "Hệ thống › nhóm › mục",
   menu trái 4 nhóm (Cửa hàng · In ấn · Sửa chữa / BH · Dữ liệu) + ô lọc (phím /) + chip trạng thái (máy in, sao lưu).
   Điện thoại: #/he-thong = danh sách mục; trang con có nút ← Hệ thống. Đợt 1 chưa chuyển nội dung: mục trỏ về trang cũ (#/cai-dat?m=…, #/mau-in, …). */
import { sure } from '../ui/Sure';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, Menu, ShoppingCart } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api, MOCK } from '../lib/api';
import { norm } from '../lib/search';
import { Drawer } from '../pos/TopBar';
import { usePos } from '../pos/usePos';
import { KeysBtn } from '../ui/Keys';
import { useMq } from '../ui/useMq';
import { bkWarn, type BkState } from './DataPage';
import { agentChip, PRN0, type PrnState } from './PrintSetup';
import { SYS_GR, type It } from './sysNav';
export { SYS_GR };

const SET_K = ['shop', 'pay', 'rule', 'prn', 'look', 'svc', 'hold', 'anh', 'ud', 'off'];
export const sysCur = (h = location.hash) => {
  const m = /^#\/cai-dat(?:\?m=(\w+))?/.exec(h);
  return m ? (m[1] === 'cc' || m[1] === 'drf' ? 'rule' : m[1] ?? 'shop') : h.startsWith('#/mau-in') ? 'mau' : h.startsWith('#/du-lieu') ? 'du' : h.startsWith('#/nhap-xuat') ? 'nx' : h.startsWith('#/xuat-excel') ? 'xx' : '';
};

function SysNav({ cur, full }: { cur: string; full?: boolean }) {
  const pos = usePos(), mgr = pos.role !== 'nv', [q, setQ] = useState(''), inp = useRef<HTMLInputElement>(null);
  const prn = useQuery({ queryKey: ['print'], queryFn: () => api.get<PrnState>('print/jobs'), enabled: mgr && !MOCK, refetchInterval: 300_000 }).data ?? PRN0;
  const bk = useQuery({ queryKey: ['backup'], enabled: !MOCK && mgr, refetchInterval: 600_000, queryFn: () => api.get<BkState>('system/backup') }).data, bw = mgr ? bkWarn(bk) : null;
  useEffect(() => {
    const k = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !t.isContentEditable) { e.preventDefault(); inp.current?.focus(); } };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, []);
  const nq = norm(q.trim()), hit = (x: It) => !nq || norm(x.t).includes(nq) || x.kw.includes(nq);
  const gs = SYS_GR.map(([g, xs]) => [g, xs.filter((x) => (mgr || x.nv) && hit(x))] as const).filter(([, xs]) => xs.length);
  const chip = (k: string) => k === 'prn' && mgr ? <span className={`tag ${prn.agent.on ? 'ok' : ''}`} data-testid="ag-chip">{agentChip(prn)}</span>
    : k === 'du' && bw ? <span className="tag bad" data-testid="sys-bk">{bw}</span> : null;
  return <nav className={`overflow-auto p-2 flex flex-col gap-0.5 min-w-0 ${full ? '' : 'border-r border-line'}`} aria-label="Mục Hệ thống" data-testid="sys-nav">
    <input ref={inp} id="sys-q" className="fld !h-8 mb-1" placeholder="Lọc mục cài đặt… ( / )" aria-label="Lọc mục cài đặt" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') { const f = gs[0]?.[1][0]; if (f) { location.hash = f.to; setQ(''); } } if (e.key === 'Escape') setQ(''); }} />
    {gs.map(([g, xs]) => <div key={g} role="group" aria-label={g}><div className="text-[11px] font-semibold text-muted uppercase mt-2 mb-0.5 px-2">{g}</div>
      {xs.map((x) => <a key={x.k} href={x.to} onClick={(e) => { if (!dirtyNow || e.ctrlKey || e.metaKey) return; e.preventDefault(); void leaveOk().then((y) => { if (y) location.hash = x.to; }); }} {...(SET_K.includes(x.k) ? { 'data-t': x.k } : {})} data-sys={x.k} aria-current={x.k === cur ? 'page' : undefined}
        className={`flex w-full items-center gap-2 min-h-8 touch-44 px-2 rounded-md text-left text-[12.5px] ${full ? 'max-sm:min-h-11 border-b border-line' : ''} ${x.k === cur ? 'bg-primary/12 font-semibold' : 'hover:bg-surface-2'}`}>
        <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">{x.t}</span>{chip(x.k)}{full && <span aria-hidden className="text-muted">›</span>}</a>)}</div>)}
    {!gs.length && <p className="text-[12px] text-muted px-2 m-0">Không có mục khớp "{q}"</p>}
  </nav>;
}

/* HT-2 C3: thanh Lưu dính dưới — nổi màu khi có thay đổi chưa lưu; rời trang (menu Hệ thống / đóng tab) khi chưa lưu → hỏi */
let dirtyNow = false;
export function useSysDirty(d: boolean) {
  useEffect(() => {
    dirtyNow = d;
    const f = (e: BeforeUnloadEvent) => { if (dirtyNow) e.preventDefault(); };
    addEventListener('beforeunload', f);
    return () => { dirtyNow = false; removeEventListener('beforeunload', f); };
  }, [d]);
}
export const leaveOk = async () => !dirtyNow || !!await sure('Có thay đổi chưa lưu', { d: 'Rời trang này thì phần vừa sửa sẽ mất.', ok: 'Bỏ thay đổi', no: 'Sửa tiếp', bad: true });
export function SaveBar({ dirty, children }: { dirty: boolean; children: ReactNode }) {
  useSysDirty(dirty);
  return <div className={`sticky bottom-0 z-10 flex flex-wrap items-center gap-2 py-2 px-2 rounded-lg border ${dirty ? 'bg-warning/15 border-warning' : 'bg-surface border-line'}`} data-testid="sys-save">
    {dirty ? <span className="text-[12.5px] font-semibold" role="status">Có thay đổi chưa lưu</span> : <span className="text-[12px] text-muted">Đã lưu</span>}<span className="flex-1" />{children}</div>;
}

/* children: nội dung trang (vùng phải, tự cuộn). title: tên mục cho đầu trang. */
export function SysShell({ title, children, home }: { title: string; children?: ReactNode; home?: boolean }) {
  const [drawer, setDrawer] = useState(false), ph = useMq(), cur = home ? '' : sysCur();
  const g = SYS_GR.find(([, xs]) => xs.some((x) => x.k === cur))?.[0];
  return <div className="flex flex-col h-dvh">
    <header className="flex items-center gap-2 h-12 px-2.5 bg-surface border-b border-line flex-none min-w-0">
      <button className="btn ghost ib" onClick={() => setDrawer(true)} aria-label="Mở menu chức năng"><Menu /></button><KeysBtn />
      {ph && !home ? <a className="btn sm max-sm:min-h-11" href="#/he-thong" data-testid="sys-back"><ChevronLeft />Hệ thống</a>
        : <span className="grid place-items-center size-7 rounded-lg bg-primary text-primary-fg text-[11px] font-extrabold flex-none">SP</span>}
      <b className="text-[13px] min-w-0 truncate" data-testid="sys-crumb">{ph && !home ? title : <>Hệ thống{g ? <span className="font-normal text-muted"> › {g}</span> : null}{home ? '' : ' › ' + title}</>}</b>
      <span className="flex-1" />
      <a className="btn" href="#/"><ShoppingCart /><span className="max-sm:hidden">Bán hàng</span></a>
    </header>
    <div className={`flex-1 min-h-0 grid ${home ? '' : 'md:grid-cols-[230px_minmax(0,1fr)]'}`}>
      {(home || !ph) && <SysNav cur={cur} full={home} />}
      {!home && <main className="min-h-0 min-w-0 flex flex-col overflow-hidden">{children}</main>}
    </div>
    <Drawer open={drawer} onClose={() => setDrawer(false)} />
  </div>;
}

/* #/he-thong: điện thoại = danh sách mục · máy tính = mở mục đầu được phép */
export function SysHome() {
  const pos = usePos(), ph = useMq();
  useEffect(() => { if (!ph) location.replace(pos.role === 'nv' ? '#/cai-dat?m=svc' : '#/cai-dat?m=shop'); }, [ph, pos.role]);
  return <SysShell title="Hệ thống" home />;
}
