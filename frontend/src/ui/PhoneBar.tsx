/* BC-1 (bo-cuc-1.html): thanh lọc trên điện thoại dùng chung — ô tìm + Lọc (số lọc đang bật, Alt+L) + ⋯ công cụ ·
   lọc đang bật thành nhãn một hàng (× bỏ từng cái) · dòng đếm kết quả. Bảng Lọc / Công cụ mở từ dưới lên. */
import { useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Modal } from './Modal';

export type PTag = [key: string, label: string, rm: () => void];
export function PhoneBar({ search, tags, onClear, n, unit, filters, tools, info, right }: {
  search: ReactNode; tags: PTag[]; onClear: () => void; n: number; unit: string;
  filters: (close: () => void) => ReactNode; tools?: ReactNode; info?: ReactNode; right?: ReactNode;
}) {
  const [dlg, setDlg] = useState<'' | 'lo' | 'more'>('');
  /* trả con trỏ về nút đã mở (Modal nhớ ô tự focus bên trong nên không tự trả được) */
  const close = () => { const b = dlg === 'lo' ? 'b-lo' : 'b-tools'; setDlg(''); setTimeout(() => document.getElementById(b)?.focus(), 0); };
  return <>
    <div className="flex items-center gap-1.5 mb-1.5">
      {search}
      <button className="btn sm whitespace-nowrap flex-none" id="b-lo" data-k="l" aria-haspopup="dialog" aria-label={'Lọc' + (tags.length ? ', đang bật ' + tags.length : '') + ' (Alt+L)'} onClick={() => setDlg('lo')}>
        Lọc{tags.length > 0 && <span className="ml-1 inline-grid place-items-center min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-fg text-[11px]" data-testid="lo-n">{tags.length}</span>}</button>
      {tools && <button className="btn sm flex-none" id="b-tools" aria-haspopup="dialog" aria-label="Công cụ khác" onClick={() => setDlg('more')}>⋯</button>}
    </div>
    {tags.length > 0 && <div className="flex items-center gap-1 mb-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none]" data-testid="lo-tags" aria-label="Lọc đang bật">
      {tags.map(([k, t, rm]) => <span key={k} className="tag inline-flex items-center !pr-0 flex-none">{t}
        <button className="btn ghost !h-8 !w-8 !min-h-0 !p-0" data-rm={k} aria-label={'Bỏ lọc ' + t} onClick={rm}><X size={14} /></button></span>)}
      {tags.length > 1 && <button className="btn sm ghost flex-none" data-testid="lo-clr" onClick={onClear}>Xoá lọc</button>}
    </div>}
    <div className="flex items-center gap-1.5 mb-1 text-[12.5px]">
      <span className="flex-1 min-w-0 truncate" data-testid="lo-cnt">{n} {unit}{info}</span>
      {right}
    </div>
    {dlg === 'lo' && <Modal sheet size="sm" title="Lọc" onClose={close} footer={<>
      <button className="btn" data-testid="lo-clr2" onClick={() => { onClear(); close(); }}>Xoá lọc</button>
      <button className="btn pri flex-1" data-testid="lo-ok" onClick={close}>XEM {n} {unit.toUpperCase()}</button></>}>
      <div className="grid gap-3">{filters(close)}</div>
    </Modal>}
    {dlg === 'more' && <Modal sheet size="sm" title="Công cụ" onClose={close}>
      <div className="grid gap-1.5 [&>*]:w-full [&_.btn]:justify-start" onClick={(e) => { if ((e.target as HTMLElement).closest('[data-close]')) close(); }}>{tools}</div>
    </Modal>}
  </>;
}
/* nút lựa chọn trong bảng Lọc (radio), 2 cột */
export function PRadio({ on, onPick, children, n, ...a }: { on: boolean; onPick: () => void; children: ReactNode; n?: number } & Record<`data-${string}`, string>) {
  return <button role="radio" aria-checked={on} autoFocus={on} {...a}
    className={`w-full flex items-center justify-between gap-1 min-h-10 px-2 text-[13px] leading-tight rounded-md border text-left cursor-pointer ${on ? 'border-primary bg-soft text-soft-ink font-bold' : 'border-line'}`}
    onClick={onPick}><span>{children}</span>{n != null && <span className="text-muted text-[12px] num">{n}</span>}</button>;
}
