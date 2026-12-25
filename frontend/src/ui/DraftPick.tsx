/* DRF-04: mở nghiệp vụ mà đang có nháp thì hỏi: Enter = tiếp tục nháp mới nhất (nút đầu được focus), Esc = lập mới */
import * as Drafts from '../lib/drafts';
import { Modal } from './Modal';

export const ExpTag = ({ d }: { d: Drafts.Drf }) => { const l = Drafts.left(d); return l == null ? null : l <= 3 ? <span className="tag bad">còn {l} ngày</span> : <span>còn {l} ngày</span>; };

export function DraftPick({ title, list, onPick, onNew, onDel, onClose, id, testid }: {
  title: string; list: Drafts.Drf[]; onPick: (id: string) => void; onNew: () => void; onDel: (id: string) => void; onClose: () => void; id: string; testid: string;
}) {
  return (
    <Modal size="sm" sheet title={title} onClose={onClose} /* MH-13 W7: điện thoại khung nhỏ từ dưới lên */
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn" onClick={onNew}>LẬP MỚI</button></>}>
      <div data-testid={testid} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onNew(); } }}>
        <p className="mt-0">Tiếp tục nháp? <span className="text-[11.5px] text-muted max-sm:hidden">Enter = tiếp tục nháp mới nhất · Esc = lập mới</span></p>
        {list.map((d, i) => (
          <div key={d.id} className="flex items-center gap-2 py-1.5 border-b border-line">
            <span className="flex-1 min-w-0"><b>{d.title}</b><span className="block text-[11.5px] text-muted">{Drafts.when(d)} · {d.by} · {d.quay} · <ExpTag d={d} /></span></span>
            <button id={i ? undefined : id} autoFocus={!i} className={`btn ${i ? '' : 'pri'}`} onClick={() => onPick(d.id)}>Tiếp tục</button>
            <button className="btn ghost" onClick={() => onDel(d.id)}>Xoá</button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
