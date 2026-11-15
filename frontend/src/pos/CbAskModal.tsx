import { Package } from 'lucide-react';
import { byId } from '../data/mock';
import { kidTxt, type CbAsk } from '../lib/combo';
import { lineName } from './usePos';
import type { Line } from '../lib/types';
import { Modal } from '../ui/Modal';

/* HH-5a (DUYỆT WIREFRAME combo.html mục 3): bộ đóng sẵn hết bộ mà đủ hàng lẻ → "Đóng thêm n bộ?"; hàng lẻ thiếu mà còn bộ → "Rã n bộ để lấy?".
   Enter = đồng ý (nút chính tự focus) · Esc = Không (theo quy định bán âm kho). Phiếu ĐB / RB lập cùng HĐ ở máy chủ. */
export function CbAskModal({ a, l, onYes, onNo }: { a: CbAsk; l: Line; onYes: () => void; onNo: () => void }) {
  const b = byId(a.id), mk = a.kind === 'mk', rest = mk ? [] : b.cb!.items.filter((k) => !(k.pid === l.pid && (k.vid || null) === (l.vid ?? null)));
  return (
    <Modal size="xs" title={<span className="inline-flex items-center gap-2"><Package className="size-4" />{mk ? 'Hết bộ đóng sẵn' : 'Kho lẻ không đủ'}</span>} onClose={onNo}
      footer={<><button className="btn" onClick={onNo}>Không · Esc</button><button className="btn pri flex-1" autoFocus data-testid="cb-yes" onClick={onYes}>{mk ? 'Đóng thêm' : 'Rã'} {a.n} bộ · Enter</button></>}>
      <div data-testid="cb-ask" className="text-[13.5px] leading-relaxed">
        {mk
          ? <p><b>{b.name}</b> chỉ còn <span className="num whitespace-nowrap">{b.stock} bộ</span> trên kệ, đủ hàng lẻ để ghép. Đóng thêm <b className="num whitespace-nowrap">{a.n} bộ</b> từ hàng lẻ? (phiếu Đóng bộ đi kèm HĐ)</p>
          : <><p><b>{lineName(l)}</b>: kho lẻ không đủ. Còn <span className="num whitespace-nowrap">{b.stock} bộ</span> <b>{b.name}</b>.</p>
            <p className="mt-1">Rã <b className="num whitespace-nowrap">{a.n} bộ</b> để lấy? Phần còn lại về kho lẻ: {rest.map((k) => kidTxt(k, a.n)).join(', ')}.</p></>}
        <p className="text-[12px] text-muted mt-2">Không: theo quy định bán âm kho.</p>
      </div>
    </Modal>
  );
}
