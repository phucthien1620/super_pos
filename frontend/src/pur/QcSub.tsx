/* QC-1: dòng nhỏ quy cách đóng gói NCC dưới tên hàng ở các màn mua hàng (đơn mua, phiếu nhập, Trả NCC, Cần mua) */
import { byId } from '../data/mock';
import { qcTxt } from '../lib/qc';

export function QcSub({ l }: { l: { pid: string; vid: string | null } }) {
  const p = byId(l.pid), t = p ? qcTxt(p, l.vid) : '';
  return t ? <span className="block text-[11px] text-muted font-normal" data-testid="qc-sub">{t}</span> : null;
}
