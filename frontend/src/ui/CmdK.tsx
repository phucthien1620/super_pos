/* S1 / NAV-01 (DUYỆT WIREFRAME POS · gọn giao diện): ô lệnh Ctrl+K dùng chung mọi màn. Gõ không dấu tên hộp / màn, kèm phím tắt; ↑↓ · Enter mở;
   lệnh vừa dùng lên đầu (nhớ ở máy). Màn đăng ký lệnh riêng bằng usePageCmds; luôn có lệnh mở các màn (theo quyền) */
import { SYS_GR } from '../sys/sysNav';
import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePos } from '../pos/usePos';
import { match } from '../lib/search';
import { Modal } from './Modal';
import { notes } from './Toast';

export type Cmd = [name: string, key: string, run: () => void, kw?: string /* POS-19: từ khoá tìm thêm (không dấu) */, why?: string /* POS-19: chưa làm được → lệnh mờ + lý do */];
let pageCmds: Cmd[] = [];
/* gán mỗi lần vẽ để lệnh luôn dùng trạng thái mới nhất; rời màn thì xoá */
export function usePageCmds(list: Cmd[]) {
  pageCmds = list;
  useEffect(() => () => { pageCmds = []; }, []);
}
/* e2e POS-19: đọc lệnh của màn (tên, phím, lý do mờ) */
if (typeof window !== 'undefined') (window as unknown as { __sposCmds: () => [string, string, string][] }).__sposCmds = () => pageCmds.map((c) => [c[0], c[1], c[4] ?? '']);
const NAV: [string, string, boolean][] = [['Bán hàng', '#/', true], ['Báo giá · Đặt hàng', '#/bao-gia', true], ['Mua hàng', '#/mua-hang', true], ['Hàng hoá', '#/hang-hoa', false], ['Thêm ảnh nhanh', '#/hang-hoa/anh', false],
  ...SYS_GR.flatMap(([g, xs]) => xs.map((x) => ['Hệ thống · ' + g + ' · ' + x.t, x.to, !!x.nv] as [string, string, boolean]))]; /* HT-2: mọi mục Hệ thống */
const RK = 'spos.cmd.v1';
/* nút ⌕ trên thanh trên mở cùng ô lệnh */
export const cmdk = { open: () => {} };
const recent = (): string[] => { try { return JSON.parse(localStorage.getItem(RK) ?? '[]'); } catch { return []; } };

export function CmdK() {
  const pos = usePos();
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), [sel, setSel] = useState(0);
  cmdk.open = () => { setOpen(true); setQ(''); setSel(0); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); setQ(''); setSel(0); } };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, []);
  if (!open) return null;
  const here = location.hash.split('?')[0] || '#/';
  const nav: Cmd[] = NAV.filter(([, h, nv]) => (nv || pos.role !== 'nv') && h !== here).map(([n, h]) => ['Mở màn ' + n, '', () => { location.hash = h; }]);
  const rc = recent(), all: Cmd[] = [...pageCmds, ...nav, ['Thông báo vừa rồi (xem lại lỗi / thông báo đã tắt)', '', () => notes.open()]]; /* UX-3 */
  const list = all.map((c, i) => ({ c, r: rc.indexOf(c[0]), i })).sort((a, b) => (a.r < 0 ? 99 : a.r) - (b.r < 0 ? 99 : b.r) || a.i - b.i).map((x) => x.c).filter((c) => match(q, c[0] + ' ' + c[1] + ' ' + (c[3] ?? '')));
  const at = Math.max(0, Math.min(sel, list.length - 1));
  const run = (c?: Cmd) => {
    if (!c || c[4]) return; setOpen(false); /* lệnh mờ: Enter không làm gì */
    try { localStorage.setItem(RK, JSON.stringify([c[0], ...rc.filter((x) => x !== c[0])].slice(0, 8))); } catch { /* riêng tư */ }
    setTimeout(c[2]);
  };
  return (
    <Modal size="md" title={<span className="inline-flex items-center gap-2"><Search className="size-4" />Ô lệnh</span>} onClose={() => setOpen(false)}>
      <input autoFocus className="fld !h-11 !text-[15px]" aria-label="Ô lệnh" data-testid="cmd-q" placeholder="Gõ việc cần làm: hoa don, thu no, gio mau… (không cần dấu)" value={q}
        onChange={(e) => { setQ(e.target.value); setSel(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setSel((at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % Math.max(1, list.length)); }
          else if (e.key === 'Enter') { e.preventDefault(); run(list[at]); }
        }} />
      <div className="flex flex-col mt-2 max-h-[52dvh] overflow-auto" role="listbox" aria-label="Lệnh" data-testid="cmd-list">
        {list.map((c, i) => (
          <button key={c[0]} role="option" aria-selected={i === at} aria-disabled={!!c[4] || undefined} onMouseMove={() => setSel(i)} onClick={() => run(c)} title={c[4] ? 'Chưa làm được: ' + c[4] : undefined}
            className={`flex items-center justify-between gap-2 min-h-10 px-3 text-left text-[13px] rounded-md ${c[4] ? 'cursor-default' : 'cursor-pointer'} ${i === at ? 'bg-primary/12 font-semibold' : 'hover:bg-surface-2'}`}>
            <span className={`min-w-0 [overflow-wrap:anywhere] ${c[4] ? 'text-muted' : ''}`}>{c[0]}{c[4] && <span className="font-normal text-[11.5px]" data-testid="cmd-why"> · {c[4]}</span>}</span>{c[1] && <kbd className={`num text-[11px] text-muted border border-line rounded px-1.5 whitespace-nowrap flex-none ${c[4] ? 'opacity-60' : ''}`}>{c[1]}</kbd>}
          </button>
        ))}
        {!list.length && <p className="text-muted text-center py-6 m-0">Không có lệnh khớp "{q}"</p>}
      </div>
      <p className="text-[11.5px] text-muted mt-2 mb-0 max-sm:hidden">↑↓ chọn · Enter mở · Esc đóng · lệnh vừa dùng lên đầu</p>
    </Modal>
  );
}
