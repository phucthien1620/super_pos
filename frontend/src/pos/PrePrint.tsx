/* DUYỆT WIREFRAME POS · Thanh toán · QR + Bớt lẻ + In soạn: in TRƯỚC khi chốt giá / thu tiền, từ cuối giỏ.
   In soạn (Alt+Shift+P): phiếu không giá, SL + quy đổi; giỏ đổi sau lần in → mặc định phiếu BỔ SUNG chỉ phần đổi (chọn được in lại cả phiếu).
   In tạm (Alt+P): bill có giá "TẠM TÍNH – CHƯA THANH TOÁN" cho khách xem; không số HĐ, không trừ kho; đếm số lần in. Xem trước rồi IN (Ctrl+Enter). */
import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Sheet } from '../ui/Print';
import { prePickDoc, printDoc, tmpDoc } from './prdocs';
import { pickCuts, pickDiff, pickSnap, usePos } from './usePos';

const hm = () => new Date().toTimeString().slice(0, 5);

export function PickModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), b = pos.bill, dl = pickDiff(b), [full, setFull] = useState(!dl.length), add = dl.length > 0 && !full, cuts = pos.cutsOf(b.lines), d = prePickDoc(b, add, cuts);
  const go = async () => {
    if (!(await printDoc(d, pos.toast, { ref: 'B' + b.no }))) return; /* lệnh in lỗi (đã báo): không đánh dấu đã in soạn */
    pos.edit((x) => { x.pick = { snap: pickSnap(x), at: hm(), n: (x.pick?.n ?? 0) + 1, cuts: pickCuts(x, cuts) }; });
    pos.toast(`Đã gửi in phiếu soạn${add ? ` bổ sung (${dl.length} dòng)` : ''} · lần ${(b.pick?.n ?? 0) + 1}`); onClose();
  };
  return (
    <Modal size="lg" title={'In phiếu soạn hàng' + (add ? ' · BỔ SUNG' : '')} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn pri xl" id="pk-ok" autoFocus onClick={() => void go()}>IN{add ? ' BỔ SUNG' : ''} · Ctrl+Enter</button></>}>
      <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)] items-start">
        <div className="overflow-auto" data-testid="pick-slip"><Sheet d={d} size="K80" /></div>
        <div className="flex flex-col gap-2 text-[12.5px]">
          {dl.length > 0 ? <div className="rounded-lg border-2 border-fg p-2" data-testid="pick-chg"><b>Giỏ đã đổi sau lần in soạn {b.pick!.at}</b>: {dl.length} dòng.
            <label className="flex gap-2 mt-1"><input type="radio" name="pk-m" checked={!full} onChange={() => setFull(false)} />Chỉ in phần thay đổi (bổ sung)</label>
            <label className="flex gap-2"><input type="radio" name="pk-m" checked={full} onChange={() => setFull(true)} />In lại cả phiếu</label></div>
            : b.pick && <p className="m-0 text-muted">Đã in soạn lúc {b.pick.at}, giỏ chưa đổi. In lại cả phiếu?</p>}
          <p className="m-0 text-[11.5px] text-muted">Phiếu soạn không có giá, không trừ kho, không cấp số hoá đơn. In xong có thể Giữ bill (F7) để bán khách khác trong lúc soạn; quay lại chốt giá và thu tiền như thường.</p>
        </div>
      </div>
    </Modal>
  );
}

export function TmpModal({ onClose }: { onClose: () => void }) {
  const pos = usePos(), b = pos.bill, d = tmpDoc(b);
  const go = async () => {
    if (!(await printDoc(d, pos.toast, { ref: 'B' + b.no }))) return;
    pos.edit((x) => { x.tmpN = (x.tmpN ?? 0) + 1; });
    pos.toast(`Đã gửi in bill tạm (lần ${(b.tmpN ?? 0) + 1})`); onClose();
  };
  return (
    <Modal size="lg" title="In bill tạm (tạm tính)" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn pri xl" id="tmp-ok" autoFocus onClick={() => void go()}>IN BILL TẠM · Ctrl+Enter</button></>}>
      <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)] items-start">
        <div className="overflow-auto" data-testid="tmp-slip"><Sheet d={d} size="K80" /></div>
        <p className="m-0 text-[11.5px] text-muted">Bill tạm: không cấp số hoá đơn, không trừ kho, không ghi doanh thu, không ghi nợ. Giỏ vẫn sửa được sau khi in; in lại sẽ ghi lần mới.</p>
      </div>
    </Modal>
  );
}
