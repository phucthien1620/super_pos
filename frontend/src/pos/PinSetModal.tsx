import { useState } from 'react';
import { byId, pinned } from '../data/mock';
import { Modal } from '../ui/Modal';
import { usePos } from './usePos';

/* H4 (DUYỆT WIREFRAME POS · gọn giao diện): ghim hàng vào bộ ghim ngay trên POS (Chủ / Người nhà): tick bộ ghim + tạo bộ mới.
   Bộ ghim là cấu hình dùng chung cửa hàng: sửa mảng pinned → lib/sync đẩy lên máy chủ (settings/pinned, máy chủ kiểm quyền) */
export function PinSetModal({ pid, onClose }: { pid: string; onClose: () => void }) {
  const pos = usePos(), p = byId(pid), key = 'p:' + pid;
  const [on, setOn] = useState(() => new Set(pinned.filter((s) => s.items.includes(key)).map((s) => s.id)));
  const [name, setName] = useState('');
  const save = () => {
    pinned.forEach((s) => { const has = s.items.includes(key); if (on.has(s.id) && !has) s.items.push(key); if (!on.has(s.id) && has) s.items = s.items.filter((x) => x !== key); });
    if (name.trim()) pinned.push({ id: 's' + Date.now(), name: name.trim(), enabled: true, items: [key], from: '', to: '', lunar: false });
    const list = [...pinned.filter((s) => on.has(s.id)).map((s) => s.name), ...(name.trim() ? [name.trim()] : [])];
    onClose(); pos.toast(list.length ? `Đã ghim ${p.name} vào: ${list.join(', ')}` : `Đã bỏ ghim ${p.name}`);
  };
  return (
    <Modal ce fit sheet size="sm" title={'Ghim ' + p.name} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn pri xl" data-testid="pin-ok" onClick={save}>LƯU GHIM</button></>}>
      <div className="flex flex-col" data-testid="pin-list">
        {pinned.map((s) => (
          <label key={s.id} className="flex items-center gap-2 min-h-11 px-1 border-b border-line cursor-pointer">
            <input type="checkbox" data-set={s.id} checked={on.has(s.id)} onChange={() => { const n = new Set(on); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); setOn(n); }} />
            <span className="flex-1">{s.name}</span><span className="text-[11.5px] text-muted">{s.items.length} mục{s.enabled ? '' : ' · đang tắt'}</span>
          </label>
        ))}
      </div>
      <label className="lbl mt-3" htmlFor="pin-new">＋ Bộ ghim mới (tuỳ chọn)</label>
      <input id="pin-new" className="fld" placeholder="VD: Tết, Mùa khô" value={name} onChange={(e) => setName(e.target.value)} />
      <p className="text-[11.5px] text-muted mt-2 mb-0">Bộ ghim là tab ô hàng dùng chung cả cửa hàng. Bật / tắt, xếp thứ tự, hạn dùng sửa ở Hàng hoá › Bộ ghim.</p>
    </Modal>
  );
}
