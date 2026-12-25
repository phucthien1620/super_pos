import { ShowHd } from '../ship/PgSum';
import { sortDue, lateD, nearD, type Due } from '../lib/due';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ckDue, q2, tierTxt } from '../lib/ck';
import { DUE, dueMin, dueTxt, whenTxt } from '../lib/when';
import { askApi } from '../lib/ask';
import { useEffect, useRef, useState } from 'react';
import { byId, store } from '../data/mock';
import { ccNum } from '../lib/cc';
import { noCost } from '../lib/items';
import { fmt } from '../lib/pricing';
import { Drop, Item } from '../ui/Drop';
import { Modal } from '../ui/Modal';
import { usePos, type Task, type RemKind } from './usePos';
import { doneBy, type Drv, type Ship } from '../ship/ShipPage';
import { SugModal } from '../pur/SugBox';
import { quoteRules } from '../data/docs';
import { api, MOCK } from '../lib/api';
import { InvModal } from './HistModal';
import { dm, isOpen, remain } from '../lib/docs';
import { poOpen, preLeft, xeDays, xeWaits, type Po, type PurState } from '../lib/pur';
import { stockOf } from '../lib/pricing';
import { Phone } from 'lucide-react';
import type { PurInit } from '../pur/PurModal';
import { ShortModal, useShorts, type Short } from './ShortModal';
import { usePpl, WhoModal } from './WhoModal';
import { DocCall } from './DocCall';
import { page, sendPrint } from '../lib/printq';
import { BTN, CALL } from '../lib/docTask';
import { OffXem, useOffXem } from './OffXem';
import { agoT, askLeft, atShop, c6Late, code, day, ddm, DONE, gkMiss, henT, itName, ktDue, remOf, scApi, scDue, SHUT, ST, waitOf } from '../lib/sc';

/* RMD-04 + P12 (DUYỆT WIREFRAME POS · gọn giao diện): hộp Việc cần làm xử lý tại chỗ. Lọc Tất cả · Cần duyệt · Theo dõi · Chuyển khoản chờ;
   mỗi dòng 1 nút chính + ⋯ (để sau 1 / 3 / 7 ngày · mở trang đầy đủ); bấm dòng / Space mở chi tiết; ↑↓ · Enter = nút chính · L = để sau 1 ngày; hoàn tác 10 giây.
   Việc dính tiền / duyệt của nhân viên ngoài cần PIN */
type Grp = 'duyet' | 'theo' | 'ck';
const K: Record<RemKind, [Grp, string, string, boolean?]> = {
  'Đặt hàng': ['theo', 'Đưa vào giỏ', 'Bill mới mang hàng còn lại của đơn, trừ cọc'], 'Báo giá': ['theo', 'Đưa vào giỏ', 'Bill mới theo giá báo (hết hạn thì tính lại)'],
  'Giao hàng': ['theo', 'Mở phiếu', 'Mở đúng phiếu ở màn Giao nhận: chọn người giao, Bắt đầu giao, Đã giao, nộp tiền COD'], 'Sửa chữa': ['theo', 'Mở phiếu', 'DV-C1: phiếu sửa / bảo hành sắp tới / quá hẹn, chờ khách duyệt báo giá, xong mà khách chưa lấy. Gọi khách rồi mở đúng phiếu ở Dịch vụ'],
  'Chạy hàng': ['theo', 'Mở Nhập hàng', 'Mở hộp Nhập hàng trên POS để nhập hàng đã mua'], 'Hàng chờ duyệt': ['duyet', 'Duyệt', 'Bổ sung giá vốn (số hoặc mã chữ), kiểm giá lẻ rồi duyệt', true],
  'Bán âm kho': ['duyet', 'Đã kiểm', 'Đếm lại kệ; lệch thì sửa tồn trong hộp thông tin', true],
  'Chuyển khoản': ['ck', 'Đã nhận tiền', 'Mở app ngân hàng, thấy đúng số tiền + nội dung thì bấm Đã nhận tiền', true],
  /* GN2-1: người giao bấm "Khách chuyển khoản" tại chỗ khách — chỉ Chủ / Người nhà xác nhận (máy chủ kiểm), người giao đang đứng chờ */
  /* BH-1: khách báo giao thiếu — kiểm rồi xử lý (giao bù · hoàn tiền / trừ nợ · không thiếu) · MH-2: phiếu trả NCC dừng quá 7 ngày ở một bước */
  'Báo thiếu': ['theo', 'Xử lý', 'Kiểm kệ / hỏi người giao rồi chọn: giao bù · hoàn tiền / trừ nợ · không thiếu'],
  'Chưa giao thợ': ['theo', 'Giao thợ', 'HH-5b: chọn người làm (nhân viên / đối tác ngoài) cho dòng công của HĐ; đối tác ngoài thì máy ghi phải trả'],
  'CK NCC': ['theo', 'Mở', 'Chiết khấu NCC theo kỳ (MH-5): mở đúng NCC ở Mua hàng › Chiết khấu kỳ để chốt kỳ / nhập mức kỳ mới / xem còn thiếu bao nhiêu'],
  'Hỏi hãng': ['theo', 'Mở phiếu', 'DV-C2: món gửi NCC / hãng / thợ ngoài quá số ngày (Mẫu in › Dịch vụ) chưa nhận về. Gọi hỏi nơi gửi rồi mở phiếu'],
  'Đang ở ngoài': ['theo', 'Mở phiếu', 'Món đã gửi NCC / hãng / thợ ngoài, chưa nhận về (người dùng 2026-12-07: gửi đi là dễ quên). Hiện từ ngày gửi; vàng: sắp tới ngày NCC hẹn trả (nếu có) / ngày gọi hỏi · quá hạn thành Hỏi hãng (đỏ)'],
  'Giá khách': ['theo', 'Mở phiếu', 'DV-19: món gửi ngoài đã nhận về, còn công / vật tư NCC chưa gõ giá tính khách. Mở phiếu, bấm Giá khách (trống = gợi ý bằng vốn); gõ lúc trả máy cũng được'],
  'Tiền hãng': ['theo', 'Mở phiếu', 'DV-5: nhân viên nhận hàng về từ hãng / thợ, chưa ghi tiền. Mở phiếu, bấm Ghi tiền hãng'],
  /* DV-7: món sửa — nhân viên đã đề nghị linh kiện (chỉ Chủ / Người nhà) · nhận từ hôm trước chưa kiểm · xong mà chưa gọi khách */
  'Chờ báo giá': ['duyet', 'Báo giá', 'Nhân viên đã đề nghị linh kiện. Mở phiếu: linh kiện điền sẵn, gõ tiền công rồi Lưu báo giá — hoặc Trả lại đề nghị kèm lý do'],
  'Gửi ngoài': ['duyet', 'Mở phiếu', 'NV-5: nhân viên đề nghị gửi món ra NCC / hãng / thợ ngoài (kèm lý do). Mở phiếu: Gửi NCC / hãng, hoặc Bỏ đề nghị'],
  'Giá bán': ['duyet', 'Xem giá', 'MH-8: gợi ý giá bán sau phiếu nhập (vốn lệch > 5%). Từng dòng: Áp · Giữ giá cũ · để sau', true],
  'Chưa kiểm': ['theo', 'Mở phiếu', 'Món mới tiếp nhận chờ kiểm tra (vàng: quá hạn kiểm tra ở Cài đặt › Dịch vụ · đỏ: qua ngày). Mở phiếu, bấm Kiểm tra hoặc Giao thợ'],
  'Xong · gọi khách': ['theo', 'Mở phiếu', 'Món đã xong (hoặc không sửa được / khách từ chối). Gọi khách báo lấy rồi bấm Đã gọi khách: ghi nhật ký phiếu, ẩn nhắc'],
  /* GN-1: quyết định gửi ngoài, món còn ở tiệm — đóng gói (mọi nhân viên) · gửi đi (Chủ / Người nhà) */
  'Chờ đóng gói': ['theo', 'Mở phiếu', 'Món đã quyết định gửi NCC / hãng / thợ ngoài, còn ở tiệm. Đóng gói theo tem gửi ngoài rồi bấm Đã đóng gói (số kiện, phụ kiện, ảnh). Đỏ: để quá 1 ngày'],
  'Chờ gửi đi': ['theo', 'Gửi đi', 'Món đã đóng gói, chưa gửi. Gửi nhà xe / bưu điện / tự mang rồi bấm Gửi đi (mã vận đơn, tiền xe). Đỏ: để quá 1 ngày'],
  'Kiểm kệ': ['theo', 'Mở phiếu', 'DV-C2: món khách gửi không thấy ở lần kiểm kệ gần nhất. Tìm lại trên kệ; lần kiểm sau thấy thì tự hết'],
  'Trả trước NCC': ['theo', 'Mở đơn', 'PTT-1: đã trả trước cho NCC, quá ngày cần hàng mà NCC chưa gửi. Gọi NCC hỏi; NCC gửi nhà xe → mở đơn bấm "NCC đã gửi xe" (ghi hẹn tới bến)'],
  'Nhà xe': ['theo', 'Đã lấy', 'MH-7: NCC đã gửi hàng qua nhà xe, quá 1 ngày chưa lấy. Gọi nhà xe, lấy hàng về rồi bấm Đã lấy: mở đúng đơn mua và hộp Nhận hàng (cước điền sẵn)'],
  /* UD-1 đợt 3: phiếu mua hàng còn ≤ 3 ngày, khách có SĐT (Chủ / Người nhà) — gọi / nhắn rồi bấm Đã báo (máy chủ ghi, ẩn nhắc) */
  /* HEN-1: phiếu Thay vật tư "Khách chờ lấy ngay" — đứng đầu danh sách tới khi thay xong / trả khách */
  'Khách đang chờ': ['theo', 'Mở phiếu', 'Khách đang đứng chờ lấy ngay (chọn lúc tiếp nhận). Làm trước; xong bấm Đã thay xong / Trả khách ở phiếu'],
  'Phiếu sắp hết hạn': ['theo', 'Đã báo', 'Phiếu mua hàng khách chưa dùng sắp hết hạn. Gọi / nhắn khách quay lại dùng rồi bấm Đã báo'],
  /* MH-15 đợt 2: phiếu NCC đổi / NCC sửa đã giao, còn hàng chưa về (mọi lúc; quá 7 ngày tô đỏ) */
  'Đang ở NCC': ['theo', 'Mở phiếu', 'Hàng gửi NCC đổi / sửa chưa về. Gọi NCC hỏi; hàng về thì mở phiếu bấm Nhận hàng đổi / sửa về (Chủ / Người nhà)'],
  'Trả NCC': ['theo', 'Mở phiếu', 'Phiếu trả NCC chưa xong: đóng gói / gửi xe mà NCC chưa lấy (sau 2 ngày) hoặc dừng quá 7 ngày ở bước khác. Gọi nhà xe / NCC rồi mở đúng phiếu để làm tiếp'],
  'Bill gửi bù': ['duyet', 'Xem', 'OFF-1: bill bán lúc mất kết nối có chỗ cần Chủ / Người nhà xem (giá dưới sàn, vượt hạn mức, tồn âm, hàng đã gộp…). Tiền khách đã trả không đổi'],
  'Chờ lấy': ['theo', 'Gọi khách', 'LS-1: gói khách lấy sau đã soạn quá 3 ngày. Gọi khách hẹn ngày lấy; khách đến: quét tem ở POS. Khách không lấy nữa: Giao nhận › mở phiếu › Huỷ đơn (hàng về kho, hoàn tiền)'],
  'CK giao hàng': ['ck', 'Đã nhận tiền', 'Người giao đang chờ ở chỗ khách. Mở app ngân hàng: thấy đúng số + nội dung PG… thì bấm Đã nhận tiền (ghi phiếu thu "Thu COD (CK)", điện thoại người giao tự cập nhật); không thấy thì ⋯ Chưa thấy tiền'],
};
const F: [Grp | 'all' | 'tre', string][] = [['all', 'Tất cả'], ['tre', 'Đã trễ'], ['duyet', 'Cần duyệt'], ['theo', 'Theo dõi'], ['ck', 'Chuyển khoản chờ']];

/* TRE: nhãn hạn có chữ (không chỉ màu) — đã trễ: nền đỏ đặc · sắp trễ: vàng viền gạch. cls: màn rộng ở dòng 1, màn hẹp xuống đầu dòng 2 */
/* DV-18 (DUYỆT WIREFRAME DV-18 · dv-18.html): việc Sửa / BH cùng phiếu (≥ 2 việc) gộp một dòng — việc gấp nhất đầu (thẻ, nút chính);
   Để sau áp cả phiếu: id dòng gồm các loại việc → có loại việc mới thì hiện lại. Phiếu chỉ 1 việc giữ dòng cũ */
export type Row = Task & { sub?: Task[] };
const SCK = ['sc', 'th', 'nk', 'gk', 'dg', 'ng', 'cb', 'cg', 'cd', 'tk'];
const scNo = (r: Task) => (SCK.includes(r.id.slice(0, 2)) && r.id.slice(2) === r.code ? r.code.replace(/-\d+$/, '') : '');
export const grpRem = (ts: Task[], snz: Record<string, number>): Row[] => {
  const g = new Map<string, Task[]>(), out: (Row | string)[] = [];
  for (const r of sortDue(ts)) { const n = scNo(r); if (!n) { out.push(r); continue; } if (!g.has(n)) { g.set(n, []); out.push(n); } g.get(n)!.push(r); }
  return out.map((x): Row => { if (typeof x !== 'string') return x; const sub = g.get(x)!; if (sub.length < 2) return sub[0];
    return { ...sub[0], id: `g${x}|${[...new Set(sub.map((t) => t.kind))].sort().join(',')}`, code: x, who: sub.find((t) => !t.id.startsWith('th'))?.who ?? sub[0].who, sub,
      tel: sub.find((t) => t.tel)?.tel, ng: sub.find((t) => t.ng)?.ng }; }).filter((r) => !(snz[r.id] > Date.now()));
};
const one = (r: Row) => r.sub?.[0] ?? r;
const subLb = (t: Task) => (/-\d+$/.test(t.code) ? 'Món ' + t.code.split('-').pop() : 'Cả phiếu');
function DueTag({ r, cls }: { r: Task; cls: string }) {
  if (!r.due) return null;
  return <><span className={`tag ${r.due.late ? 'late' : 'warn soon'} ${cls}`} data-testid="rem-due" data-late={r.due.late}>{r.due.txt}</span> </>;
}
export function RemModal({ f0 = 'all', onClose, onInfo, onPur }: { f0?: Grp | 'all' | 'tre'; onClose: () => void; onInfo: (pid: string) => void; onPur: (init?: PurInit) => void }) {
  const pos = usePos();
  const [wg, setWg] = useState<Task | null>(null), [sug, setSug] = useState(false), [ox, setOx] = useState(false); /* HH-5b giao thợ · VC-2 giá bán ngay trong hộp */
  const [f, setF] = useState(f0), [sel, setSel] = useState(0), [open, setOpen] = useState<string | null>(null), [cost, setCost] = useState(''), [inv, setInv] = useState('');
  const qc = useQueryClient();
  /* GN2-1: xác nhận CK giao hàng ngay trong Việc cần làm */
  const ckShip = (r: Task, ok: boolean) => void api.post('sales/ships', { no: r.code, do: ok ? 'ckok' : 'ckno' }).then(() => {
    void qc.invalidateQueries({ queryKey: ['ships-rem'] }); void qc.invalidateQueries({ queryKey: ['ships'] });
    pos.toast(ok ? `Đã nhận ${fmt(r.amt ?? 0)}đ ${r.code} · phiếu thu Thu COD (CK) · điện thoại người giao tự cập nhật` : `Đã báo người giao: chưa thấy tiền ${r.code}`);
  }, (e) => pos.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e))));
  const ships = useShipRem().data?.ships ?? [], shipT = [...shipTasks(ships, pos.role !== 'nv', pos.can('ck_ok')), ...useMoreTasks()], [bt, setBt] = useState<Short | null>(null), shorts = useShorts().data ?? [];
  /* TRE: CK giao hàng trên cùng → đã trễ (lâu nhất đầu) → sắp trễ (gần hạn nhất đầu) → còn lại giữ thứ tự · tab Đã trễ */
  const inF = (r: Row, g: Grp | 'all' | 'tre'): boolean => g === 'all' || (r.sub ? r.sub.some((t) => inF(t, g)) : g === 'tre' ? !!r.due?.late : K[r.kind][0] === g);
  /* VC-1: điện thoại — lọc theo loại việc (tóm tắt nhanh) · Hiện hết chi tiết (máy nhớ) */
  const [kf, setKf] = useState(''), [allD, setAllD] = useState(() => { try { return localStorage.getItem('spos.rem.all') === '1'; } catch { return false; } });
  const [pf, setPf] = useState(''); /* NV-6: lọc theo người làm */
  const has = (r: Row, f: (t: Task) => boolean) => (r.sub ?? [r]).some(f); /* DV-18 W1: lọc loại việc / người làm — phiếu hiện nếu có một việc khớp */
  const all = grpRem([...pos.remList(), ...shipT], pos.snz), list = all.filter((r) => inF(r, f) && (!kf || has(r, (t) => t.kind === kf)) && (!pf || has(r, (t) => t.ng === pf))), at = Math.min(sel, Math.max(0, list.length - 1));
  const flat = all.flatMap((r) => r.sub ?? [r]), sums = [...new Set(flat.map((r) => r.kind))].map((k) => { const xs = flat.filter((r) => r.kind === k); return { k, n: xs.length, amt: xs.reduce((a, r) => a + (r.amt ?? 0), 0), late: xs.filter((r) => r.due?.late).length }; });
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, [f]); /* VC-1: không cuộn mất tab lọc + tóm tắt trên điện thoại */

  const undo = (t: string, back: () => void) => pos.toast(t, { label: 'Hoàn tác', ms: 10000, fn: back });
  const go = (r: Task) => {
    const k = K[r.kind];
    const run = () => {
      if (r.doc) { /* BDH-1 C3: nút chính theo lý do */
        const d = pos.docs.find((x) => x.no === r.doc);
        if (!d) return;
        if (r.dw && CALL.includes(r.dw) && r.dw !== 'late' && r.dw !== 'due' && r.dw !== 'exp') { setOpen(r.id); setTimeout(() => (document.querySelector(`[data-rid="${r.id}"] [data-call]`) as HTMLElement | null)?.focus(), 30); return; }
        if (r.dw === 'unsent') { onClose(); pos.setQsend({ no: d.no, ch: 'zalo', title: 'Gửi khách ' + d.no }); return; }
        if (r.dw === 'exp') { void pos.docAct(d.no, { a: 'extend' }).then(() => { onClose(); pos.setQsend({ no: d.no, ch: 'zalo', title: `Đã gia hạn ${d.no} · gửi lại khách` }); }, (e) => pos.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e)))); return; }
        if (r.dw === 'over') { onClose(); location.hash = '#/bao-gia?sel=' + d.no; return; }
        onClose(); pos.loadDoc(d, r.bn); return;
      }
      if (r.kind === 'Chạy hàng') { onClose(); onPur(r.run ? { items: [{ pid: r.run.pid, vid: null, qty: r.run.qty, ...(r.run.buy ? { buy: r.run.buy } : {}) }], fresh: true } : undefined); return; }
      if (r.kind === 'Bill gửi bù') { setOx(true); return; } /* OFF-1 2G */
      if (r.kind === 'Giá bán') { setSug(true); return; } /* MH-8C3 · VC-2: bảng Áp / Giữ ngay trong hộp (trước: mở trang Mua hàng) */
      if (r.kind === 'Giao hàng') { onClose(); location.hash = '#/giao-nhan?pg=' + r.code; return; }
      if (r.kind === 'CK giao hàng') { ckShip(r, true); return; }
      if (r.kind === 'Chờ lấy') { setOpen(r.id); return; } /* LS-1: chi tiết có SĐT bấm gọi */
      if (r.sh) { const x = shorts.find((y) => y.id === r.sh); if (x) setBt(x); return; }
      if (r.kind === 'Chờ báo giá' && r.id.startsWith('cb')) { onClose(); location.hash = `#/dich-vu?sc=${r.code.replace(/-\d+$/, '')}&bg=${+r.code.split('-').pop()! - 1}`; return; } /* DV-7: mở sẵn khung báo giá */
      if ((r.kind === 'Chờ đóng gói' || r.kind === 'Chờ gửi đi') && /^c[gd]/.test(r.id)) { onClose(); location.hash = `#/dich-vu?sc=${r.code.replace(/-\d+$/, '')}&bg=${+r.code.split('-').pop()! - 1}`; return; } /* GN-1: mở sẵn bước kế */
      if ((r.kind === 'Sửa chữa' || r.kind === 'Khách đang chờ' || r.kind === 'Hỏi hãng' || r.kind === 'Tiền hãng' || r.kind === 'Giá khách' || r.kind === 'Chưa kiểm' || r.kind === 'Xong · gọi khách' || r.kind === 'Gửi ngoài' || r.kind === 'Đang ở ngoài') && /^(sc|th|nk|gk|dg|ng|tk)/.test(r.id) || r.kind === 'Kiểm kệ' && r.id.startsWith('kk')) { onClose(); location.hash = '#/dich-vu?sc=' + r.code.replace(/-\d+$/, ''); return; } /* phiếu SC thật; việc mẫu (bản giả) giữ nút xong */
      if (r.tn) { onClose(); location.hash = '#/mua-hang?no=' + r.tn + (r.kind === 'Nhà xe' ? '&lay=1' : ''); return; }
      if (r.wk) { setWg(r); return; }
      if (r.ckSid) { onClose(); location.hash = '#/mua-hang?ck=' + r.ckSid; return; }
      if (r.kind === 'Hàng chờ duyệt' && r.pid) {
        const p = byId(r.pid), v = ccNum(cost);
        if (noCost(p) && !(v > 0)) { setOpen(r.id); pos.toast('Gõ giá vốn (số hoặc mã chữ) rồi bấm Duyệt'); setTimeout(() => document.getElementById('rd-cost')?.focus()); return; }
        const old = { st: p.st, by: p.by, costMode: p.costMode, costFix: p.costFix, costR: p.costR };
        if (v > 0) Object.assign(p, { costMode: 'cd', costFix: v, costR: v / p.base });
        p.st = 'ban'; delete p.by; setCost('');
        undo(`Đã duyệt ${p.name}`, () => Object.assign(p, old));
        return;
      }
      if (r.kind === 'Chuyển khoản') { ck(r, true); return; }
      if (r.kind === 'Phiếu sắp hết hạn') { void api.post('sales/vouchers', { code: r.code, bao: 1 }).then(() => { void qc.invalidateQueries({ queryKey: ['vc-soon'] }); pos.toast(`${r.code}: đã báo khách ${r.who}`); }, (e) => pos.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e)))); return; }
      undo(`${k[1]}: ${r.kind} ${r.code}`, pos.remDone(r));
    };
    if (k[3]) pos.guard(`${r.kind} ${r.code}: ${k[1]}.`, run); else run();
  };
  /* P12 · bước 7d: máy chủ ghi sổ quỹ (tiền về ngân hàng) hoặc nợ khách; bản thật không hoàn tác (sổ chỉ ghi thêm) */
  const ck = (r: Task, ok: boolean) => void pos.ckDone(r, ok).then((back) => {
    const t = ok ? `Đã nhận tiền ${r.code} · ${fmt(r.amt ?? 0)}đ vào ngân hàng` : `Đã chuyển ${r.code} sang nợ khách ${r.who}`;
    if (back) undo(t, back); else pos.toast(t);
  }, (e) => pos.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e))));
  /* DV-7: Đã gọi khách → máy chủ ghi nhật ký phiếu, nhắc tự hết khi tải lại danh sách phiếu */
  const goi = async (r: Task) => {
    try { await scApi.step(r.code.replace(/-\d+$/, ''), { i: +r.code.split('-').pop()! - 1, a: 'goi' }); void qc.invalidateQueries({ queryKey: ['sc'] }); pos.toast(`${r.code}: đã ghi gọi khách`); }
    catch (e) { pos.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e))); }
  };
  const later = (r: Task, d: number) => undo(`Để sau ${d} ngày: ${r.code}`, pos.remLater(r, d));
  const keys = (e: React.KeyboardEvent) => {
    if (['INPUT', 'SELECT'].includes((e.target as HTMLElement).tagName)) return;
    const r = list[at];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setSel(Math.max(0, Math.min(list.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))); }
    else if (!r) return;
    else if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); go(one(r)); }
    else if (e.key === ' ') { e.preventDefault(); setOpen(open === r.id ? null : r.id); }
    else if (e.key.toLowerCase() === 'l' && !e.altKey && !e.ctrlKey) { e.preventDefault(); later(r, 1); }
  };
  const cnt = (g: Grp | 'all' | 'tre') => all.filter((r) => inF(r, g)).length;

  return (
    <Modal size="lg" title={`Việc cần làm · ${all.length}`} onClose={onClose}>
      <div className="flex gap-1 flex-wrap" role="tablist" data-testid="rem-f">
        {F.map(([g, t]) => <button key={g} role="tab" aria-selected={f === g} className={`btn sm ${f === g ? 'pri' : ''}`} onClick={() => { setF(g); setSel(0); setOpen(null); }}>{t} ({cnt(g)})</button>)}
      </div>
      {/* VC-1 (DUYỆT WIREFRAME VC-1 · dv-8.html · t137): điện thoại — tóm tắt nhanh theo loại việc (chạm lọc), Hiện hết chi tiết */}
      <div className="sm:hidden flex flex-wrap gap-1.5 mt-2" role="group" aria-label="Tóm tắt nhanh (chạm để lọc)" data-testid="rem-sum">
        {sums.map((x) => <button key={x.k} className={`btn sm !h-7 !rounded-full ${kf === x.k ? 'pri' : ''}`} aria-pressed={kf === x.k} data-kind={x.k} onClick={() => { setKf(kf === x.k ? '' : x.k); setSel(0); }}>
          {x.k} {x.n}{pos.canCost && x.amt ? ` · ${fmt(x.amt)}đ` : ''}{x.late ? ` · ${x.late} trễ` : ''}</button>)}
      </div>
      <label className="sm:hidden flex items-center gap-2 mt-2 text-[12.5px]"><input type="checkbox" data-testid="rem-all" checked={allD} onChange={(e) => { setAllD(e.target.checked); try { localStorage.setItem('spos.rem.all', e.target.checked ? '1' : '0'); } catch { /* máy không cho lưu */ } }} />Hiện hết chi tiết</label>
      {(() => { const ns = [...new Set(flat.map((r) => r.ng).filter(Boolean))] as string[]; if (!ns.length) return null;
        const mine = flat.filter((r) => r.ng === pf), txt = () => `Việc của ${pf} · ${new Date().toLocaleDateString('vi-VN')}\n` + mine.map((r, i) => `${i + 1}. ${r.kind} ${r.code}${r.who ? ' · ' + r.who : ''} · ${r.info}`).join('\n');
        const esc = (x: string) => x.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
        return <div className="flex flex-wrap items-center gap-1 mt-2 text-[12.5px]" role="group" aria-label="Lọc theo người làm" data-testid="rem-ng"><span className="text-muted">Người làm:</span>
          {['', ...ns].map((n) => <button key={n || '*'} type="button" aria-pressed={pf === n} data-ng={n} className={`btn sm !h-7 ${pf === n ? 'pri' : ''}`} onClick={() => { setPf(n); setSel(0); }}>{n || 'Tất cả'}{n && ` (${flat.filter((r) => r.ng === n).length})`}</button>)}
          {pf && <><button type="button" className="btn sm !h-7" data-testid="rem-k80" onClick={() => void sendPrint({ html: page(`<div style="font:12px Arial;width:72mm"><b>${esc(txt()).replace(/\n/, '</b><br>').replace(/\n/g, '<br>')}<br><br>Ký nhận: ________</div>`), dev: 'k80', title: 'phiếu việc ' + pf }, pos.toast).then(pos.toast, (e) => pos.toast('Chưa in được: ' + (e instanceof Error ? e.message : String(e))))}>In phiếu việc (K80)</button>
            <button type="button" className="btn sm !h-7" data-testid="rem-zalo" onClick={() => void navigator.clipboard?.writeText(txt()).then(() => pos.toast(`Đã chép ${mine.length} việc của ${pf}: dán vào Zalo`), () => pos.toast('Máy không cho chép: chọn chữ thủ công'))}>Chép Zalo việc</button></>}
        </div>; })()}
      <AskRem />
      <div ref={box} tabIndex={0} onKeyDown={keys} data-testid="rem-list" aria-label="Việc cần làm: ↑↓ chọn, Enter nút chính, Space chi tiết, L để sau" className="mt-2 focus:outline-none">
        {!list.length && <p className="text-muted text-center py-8 m-0">Không còn việc ở mục này</p>}
        {list.map((r, i) => {
          const k = K[r.kind], on = i === at, op = open === r.id || allD, p = r.pid ? byId(r.pid) : null, r1 = one(r);
          return (
            <div key={r.id} data-rid={r.id} aria-selected={on} onClick={(e) => { if ((e.target as HTMLElement).closest('button,input')) return; setSel(i); setOpen(op ? null : r.id); box.current?.focus(); }}
              data-late={r.due ? +r.due.late : undefined}
              className={`grid grid-cols-[minmax(0,1fr)_auto] max-sm:grid-cols-1 items-center gap-x-2 gap-y-1 px-2 py-2 border-b border-line cursor-pointer ${on ? 'bg-primary/8' : 'hover:bg-surface-2'} ${r.due ? r.due.late ? 'shadow-[inset_5px_0_0_var(--color-danger)] pl-3' : 'shadow-[inset_5px_0_0_var(--color-warning)] pl-3' : on ? 'shadow-[inset_3px_0_0_var(--color-primary)]' : ''}`}>
              <div className="min-w-0">
                <div className="flex items-baseline gap-1 min-w-0 whitespace-nowrap max-sm:flex-wrap max-sm:whitespace-normal"><span className={`tag shrink-0 ${k[0] === 'duyet' ? 'warn' : k[0] === 'ck' ? 'inf' : ''}`}>{r.kind}</span><DueTag r={r} cls="shrink-0 max-sm:hidden" />{r.sub && <span className="tag shrink-0" data-testid="rem-more">+{r.sub.length - 1}</span>}
                  <b className="truncate min-w-0 max-sm:basis-full max-sm:overflow-visible max-sm:whitespace-normal max-sm:break-words max-sm:text-[14px]" data-testid="rem-code">{r.code}</b>
                  <span className="text-muted truncate min-w-0 shrink-[999] max-sm:overflow-visible max-sm:whitespace-normal max-sm:break-words" data-testid="rem-who"><span className="max-sm:hidden">· </span>{r.who}{r.sub && ` · ${r.sub.length} việc`}</span>
                  {r.dw && r.tel?.[0] && <span className="max-sm:hidden num whitespace-nowrap text-muted" data-testid="rem-ph">· {r.tel[0][1]}</span>}
                  {r.tel?.[0] && <a className="sm:hidden btn sm !h-6 num" data-testid="rem-call" href={'tel:' + r.tel[0][1].replace(/\s/g, '')} onClick={(e) => e.stopPropagation()}><Phone />{r.tel[0][1]}</a>}</div>
                <div className="text-[12px] text-muted max-sm:break-words"><DueTag r={r} cls="sm:hidden" />{!r.sub && r.info}</div>
                {r.sub && !op && <ul className="m-0 pl-4 text-[12.5px] text-muted break-words" data-testid="rem-subs">{r.sub.slice(0, 3).map((t) => <li key={t.id}><b className="text-text">{subLb(t)}</b> · {t.kind}: {t.due && t !== r.sub![0] ? t.due.txt + ' · ' : ''}{t.info}</li>)}
                  {r.sub.length > 3 && <li className="list-none">+{r.sub.length - 3} việc (Space xem hết)</li>}</ul>}
              </div>
              <div className="flex items-center gap-1 max-sm:w-full max-sm:[&>*]:!h-10">
                {r.hd && <button className="btn sm" data-testid="rem-hd" onClick={() => setInv(r.hd!)}>Xem HĐ</button>}
                {r1.id.startsWith('gk') && <button className="btn sm" data-testid="rem-goi" onClick={() => void goi(r1)}>Đã gọi khách</button>}
                <button className="btn sm pri max-sm:flex-1 max-sm:order-first" data-testid="rem-go" onClick={() => go(r1)}>{r.dw ? BTN[r.dw] + (r.bn && (r.dw === 'late' || r.dw === 'due') ? ' ' + r.bn : '') : k[1]}{k[3] && !pos.canCost ? ' (PIN)' : ''}</button>
                <Drop right label="⋯" title="Để sau · mở trang đầy đủ" className="btn sm ghost">
                  {[1, 3, 7].map((d) => <Item key={d} k={d === 1 ? 'L' : undefined} onClick={() => later(r, d)}>Để sau {d} ngày</Item>)}
                  {r.kind === 'CK giao hàng' && <Item onClick={() => ckShip(r, false)}>Chưa thấy tiền</Item>}
                  {r.kind === 'Chuyển khoản' && <Item onClick={() => pos.guard(`Ghi nợ khách ${r.who} ${fmt(r.amt ?? 0)}đ (chuyển khoản không về).`, () => ck(r, false))}>Không thấy tiền → ghi nợ khách</Item>}
                  <Item onClick={() => { onClose(); location.hash = r.doc ? '#/bao-gia?sel=' + r.doc : r.pid ? '#/hang-hoa' : '#/'; if (!r.doc && !r.pid) pos.toast(r.kind + ': trang riêng chưa có (chưa vẽ)'); }}>Mở trang đầy đủ</Item>
                </Drop>
              </div>
              {!r.sub && <RemQuick r={r} />}
              {op && (
                <div className="col-span-full text-[12.5px] border-t border-dashed border-line pt-1.5 max-sm:break-words" data-testid="rem-detail">
                  {r.sub ? r.sub.map((t) => <div key={t.id} data-sid={t.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5 border-b border-line last:border-0" data-testid="rem-sub">
                    <span className="tag shrink-0">{t.kind}</span><DueTag r={t} cls="shrink-0" />
                    <span className="flex-[1_1_12rem] min-w-0 break-words"><b>{subLb(t)}</b> · {t.info}</span>
                    <span className="flex gap-1 max-sm:w-full max-sm:[&>*]:!h-10 max-sm:[&>*]:flex-1">{t.id.startsWith('gk') && <button className="btn sm" data-testid="rem-goi" onClick={() => void goi(t)}>Đã gọi khách</button>}
                      <button className="btn sm" data-testid="rem-sgo" onClick={() => go(t)}>{K[t.kind][1]}{K[t.kind][3] && !pos.canCost ? ' (PIN)' : ''}</button></span></div>)
                    : r.dw ? null : k[2]}
                  {r.kind === 'Hàng chờ duyệt' && p && noCost(p) && <label className="flex items-center gap-2 mt-1.5">Giá vốn / {p.units[0].n}
                    <input id="rd-cost" className="fld !h-8 !w-36" placeholder="số hoặc mã chữ" value={cost} onChange={(e) => setCost(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); go(r); } }} />
                    {cost && <span className="text-muted num">= {fmt(ccNum(cost))}đ</span>}</label>}
                  {p && <button className="btn sm ml-2" onClick={() => { onClose(); onInfo(p.id); }}>Thông tin hàng</button>}
                  {r.doc && r.dw && <DocCall r={r} onClose={onClose} later={later} />}
                  {r.tel && <div className="flex flex-wrap gap-1.5 mt-1.5" data-testid="rem-tel">{r.tel.map(([t, n]) => <a key={t} className="btn sm" href={'tel:' + n.replace(/\s/g, '')}><Phone />{t} <span className="num whitespace-nowrap">{n}</span></a>)}</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {inv && (() => { const sp = ships.find((x) => x.hd === inv && x.more?.length); /* PG-S1 phiếu giao đã sửa đơn → đơn sau sửa */
        return sp ? <ShowHd s={sp} onClose={() => setInv('')} /> : <InvModal no={inv} onClose={() => setInv('')} />; })()}
      {ox && <OffXem onClose={() => { setOx(false); box.current?.focus(); }} onInfo={(pid) => { onClose(); onInfo(pid); }} />}
      {sug && <SugModal onClose={() => { setSug(false); box.current?.focus(); }} />}
      {bt && <ShortModal s={bt} onClose={() => { setBt(null); box.current?.focus(); }} />}
      {wg && <WhoModal title={`${wg.code} · ${wg.info}`} unit="lần" pay0={(wg.wpay ?? 0) / (wg.wq || 1)} onClose={() => { setWg(null); box.current?.focus(); }}
        onPick={(w) => { if (!w) { setWg(null); return; } api.post(`sales/work/${wg.wk}`, { who: w.w, pay: w.pay }).then(() => { void qc.invalidateQueries({ queryKey: ['work-rem'] }); pos.toast(`Đã giao ${wg.code} cho ${w.n}`); setWg(null); box.current?.focus(); }, (e) => pos.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e)))); }} />}
      <p className="text-[11.5px] text-muted mt-2 mb-0"><span className="max-sm:hidden">↑↓ chọn · Enter nút chính · Space chi tiết · L để sau 1 ngày · </span>Hoàn tác trong 10 giây.{!pos.canCost && ' Nhân viên ngoài: việc có (PIN) cần PIN Người nhà / Chủ.'} Việc "để sau" nhớ ở máy này.</p>
    </Modal>
  );
}

/* KH-4 Báo khách có hàng: món khách hỏi đã thêm, tồn > 0, lần hỏi có SĐT chưa báo (máy chủ purchase/asks/remind) */
/* GP-1/2 Giao nhận: Chờ giao + Đang giao (mọi người) · Chờ nộp tiền (Chủ / Người nhà); trễ hẹn lên đầu. Nút Việc đếm cùng danh sách này (mỗi phút) */
export const useShipRem = () => useQuery({ queryKey: ['ships-rem'], queryFn: () => api.get<{ ships: Ship[]; drivers?: Drv[] }>('sales/ships?days=1'), enabled: !MOCK,
  refetchInterval: 300_000 }); /* RT-1: người giao gửi CK → mảng gn, POS thấy trong ~3 giây (trước GN2-1: hỏi 15–20 giây) */
/* TRE: phiếu giao — có giờ: trễ / còn ≤ 30 phút theo phút · chỉ có ngày: qua ngày = trễ hẹn n ngày, hôm nay = giao hôm nay */
const shipDue = (x: Ship, m: number | null, late: boolean, today: string): Due | undefined => {
  if (x.st === 'nop') return undefined;
  if (m != null) return m < 0 ? { late: true, txt: dueTxt(m), m: -m } : m <= DUE ? { late: false, txt: dueTxt(m), m: -m } : undefined;
  if (!/^\d{4}-\d{2}-\d{2}/.test(x.when)) return undefined;
  const d = Math.round((Date.parse(today) - Date.parse(x.when.slice(0, 10))) / 864e5);
  return late ? lateD(`Trễ hẹn ${d} ngày`, d) : d === 0 ? nearD('Giao hôm nay', 0) : undefined;
};
export const shipTasks = (ss: Ship[], mgr: boolean, ckOk = mgr): Task[] => { /* QNV ckOk: nhân viên được tick Xác nhận tiền CK */
  const today = new Date().toLocaleDateString('sv'); /* YYYY-MM-DD như giờ hẹn của đơn đặt */
  const cks = ckOk ? ss.filter((x) => x.st === 'dang' && x.ckw).map((x): Task => ({ id: 'ck' + x.no, kind: 'CK giao hàng', code: x.no, who: `${x.name} · người giao ${x.drvName}${x.drvPhone ? ' · ' + x.drvPhone : ''}`,
    info: `chuyển ${fmt(x.ckw ?? 0)}đ · nội dung "${x.no}" · chờ xác nhận`, amt: x.ckw, hd: x.hd })) : []; /* GN2-1: lên đầu */
  /* LS-1: gói khách lấy sau không phải việc "Giao hàng"; nằm quá 3 ngày → "Chờ lấy" */
  const lay = ss.filter((x) => x.how === 'lay' && x.st === 'cho' && Date.now() - Date.parse(x.at) >= 3 * 864e5).map((x): Task => { const d = Math.floor((Date.now() - Date.parse(x.at)) / 864e5);
    return { id: 'ly' + x.no, kind: 'Chờ lấy', code: x.no, who: x.name, hd: x.hd, due: lateD(`${d} ngày chưa lấy`, d), info: `${x.kien ?? 1} kiện${x.slot ? ' · ' + x.slot : ''} · ${(x.need ?? x.cod) ? 'còn thu ' + fmt(x.need ?? x.cod) : 'ĐÃ TT'}`, ...(x.phone ? { tel: [['SĐT', x.phone]] as [string, string][] } : {}) }; });
  return [...cks, ...lay, ...ss.filter((x) => x.how !== 'lay' && (x.st === 'cho' || x.st === 'dang' || (mgr && x.st === 'nop')))
    .map((x) => { const m = x.st !== 'nop' ? dueMin(x.when) : null; /* GH-2: có giờ → theo phút; chỉ có ngày → trễ khi qua ngày */
      return { x, m, late: m != null ? m < 0 : x.st !== 'nop' && /^\d{4}-\d{2}-\d{2}/.test(x.when) && x.when.slice(0, 10) < today }; })
    .sort((a, b) => +b.late - +a.late || +(b.m != null && b.m <= DUE) - +(a.m != null && a.m <= DUE) || (a.m ?? 1e9) - (b.m ?? 1e9))
    .map(({ x, m, late }): Task => ({ id: 'pg' + x.no, kind: 'Giao hàng', code: x.no, who: x.name, hd: x.hd, ...(x.drvName ? { ng: x.drvName } : {}), due: shipDue(x, m, late, today),
      info: (x.st === 'cho' ? `Chờ giao${x.zone ? ' · ' + x.zone : ''}${x.when ? ' · hẹn ' + (/^\d{4}-/.test(x.when) ? whenTxt(x.when) : x.when) : ''}${x.drvName ? ' · ' + x.drvName : ' · chưa chọn người giao'}`
        : x.st === 'dang' ? `Đang giao · ${x.drvName}` : [x.got ? `Đã thu ${fmt(x.got)}đ · ${x.drvName} đang giữ` : `Đã giao · ${x.drvName}`, doneBy(x)].filter(Boolean).join(' · ')) + (x.st !== 'nop' && x.cod ? ' · COD ' + fmt(x.need ?? x.cod) : '') }))];
};
/* MH-7: hàng NCC gửi nhà xe chưa lấy, từ ngày gửi ≥ 1 ngày (Việc cần làm; Giao nhận dùng cùng danh sách, không lọc ngày) */
export const xeLine = (o: Po, S: PurState, mgr: boolean) => `${o.xe!.k} kiện · ${S.sup.find((x) => x.id === o.sid)?.name ?? ''} · gửi ${dm(-xeDays(o.xe!))}`
  + (mgr && o.xe!.cuoc && o.xe!.cuocBy === 'ch' ? ` · cước ${fmt(o.xe!.cuoc)}đ trả khi lấy` : '');
/* PTT-1 C2: có hẹn tới bến → nhắc từ ngày hẹn (trễ = qua hẹn); không hẹn → như MH-7 (sau 1 ngày gửi) */
const henLate = (o: Po) => (o.xe?.hen ? xeDays({ ...o.xe, d: o.xe.hen }) : -1);
const xeTasks = (S: PurState, mgr: boolean) => xeWaits(S).filter((o) => (o.xe!.hen ? henLate(o) >= 0 : xeDays(o.xe!) >= 1)).map((o): Task => ({ id: 'xe' + o.no, kind: 'Nhà xe', code: o.no, who: o.xe!.xeName, tn: o.no,
  due: o.xe!.hen ? (henLate(o) > 0 ? lateD(`trễ hẹn ${henLate(o)} ngày`, henLate(o)) : nearD('hôm nay hàng tới', 0))
    : xeDays(o.xe!) >= 2 ? lateD(`${xeDays(o.xe!)} ngày chưa lấy`, xeDays(o.xe!)) : nearD('1 ngày chưa lấy', 0), /* TRE: ≥ 2 ngày đỏ, 1 ngày vàng */
  info: `${xeLine(o, S, mgr)} · ${o.xe!.hen ? `hẹn tới ${o.xe!.hen.slice(8, 10)}/${o.xe!.hen.slice(5, 7)}` : `${xeDays(o.xe!)} ngày chưa lấy`}${mgr && preLeft(o) > 0 ? ` · đã trả trước ${fmt(preLeft(o))}` : ''}`, tel: o.xe!.xePhone ? [['Gọi nhà xe', o.xe!.xePhone]] : undefined }));
/* PTT-1 C2: đã trả trước mà quá ngày cần hàng NCC chưa gửi (chỉ Chủ / Người nhà thấy tiền) */
const preTasks = (S: PurState) => S.po.filter((o) => poOpen(o) && preLeft(o) > 0 && !o.xe && o.expOff < 0).map((o): Task => ({ id: 'pp' + o.no, kind: 'Trả trước NCC', code: o.no,
  who: S.sup.find((x) => x.id === o.sid)?.name ?? '', tn: o.no, due: lateD(`quá hẹn ${-o.expOff} ngày`, -o.expOff), info: `đã trả trước ${fmt(preLeft(o))} · NCC chưa gửi hàng`,
  tel: S.sup.find((x) => x.id === o.sid)?.phone ? [['Gọi NCC', S.sup.find((x) => x.id === o.sid)!.phone]] : undefined }));
/* BH-1 báo thiếu đang kiểm + MH-2 phiếu trả NCC dừng quá 7 ngày (máy chủ lọc; nhân viên chỉ thấy gom / đóng gói, không giá) */
type TnAway = { no: string; kind: 'doi' | 'sua'; sup: string; supPhone: string; left: number; days: number; late: boolean; val?: number };
const useTnAway = () => useQuery({ queryKey: ['tn-away'], queryFn: () => api.get<TnAway[]>('purchase/tns?away=1'), enabled: !MOCK, refetchInterval: 300_000 });
const useTnStale = () => useQuery({ queryKey: ['tn-stale'], queryFn: () => api.get<{ no: string; sup: string; supPhone: string; st: string; days: number; xe: string; xePhone: string; val?: number }[]>('purchase/tns'), enabled: !MOCK, refetchInterval: 300_000 });
const TNST: Record<string, string> = { gom: 'Đang gom', goi: 'Đã đóng gói', giao: 'Đã giao NCC · chờ NCC xác nhận' };
/* HH-5b: việc công chưa giao thợ (mọi kỳ) */
interface WkRow { id: number; no: string; name: string; q: number; who: string; back: boolean; pay?: number }
export const useWorkRem = () => useQuery({ queryKey: ['work-rem'], queryFn: () => api.get<{ rows: WkRow[] }>('sales/work'), enabled: !MOCK, refetchInterval: 300_000 /* RT-1: mảng hd / sc / mua (~3 giây) */ });
/* DV-C1: phiếu sửa — sắp tới / quá hẹn, chờ khách duyệt > 2 ngày, xong chưa lấy quá số ngày nhắc (nút Gọi khách) */
export const useScRem = () => useQuery({ queryKey: ['sc', ''], queryFn: () => scApi.list(), enabled: !MOCK, refetchInterval: 300_000 /* RT-1: mảng hd / sc / mua (~3 giây) */ }); /* DV-7B: số nút Sửa / BH làm mới mỗi 60 giây */
/* DV-C2: món không thấy ở lần kiểm kệ gần nhất (còn ở tiệm) → việc của Chủ / Người nhà cho tới lần kiểm sau thấy lại */
const useKiemRem = (on: boolean) => useQuery({ queryKey: ['sc-kiem'], queryFn: () => scApi.kiem(), enabled: !MOCK && on, refetchInterval: 300_000 });
export const useMoreTasks = (): Task[] => {
  const pos = usePos(), ss = useShorts().data ?? [], ts = useTnStale().data ?? [], ta = useTnAway().data ?? [], vs = useVcSoon(pos.canCost).data?.vouchers ?? [];
  const scs = useScRem().data ?? [], ppl = usePpl().data;
  const ox = useOffXem(pos.canCost).data, oxt: Task[] = ox?.rows.length ? [{ id: 'ox', kind: 'Bill gửi bù', code: `${ox.rows.length} bill bán lúc mất kết nối`, who: [...new Set(ox.rows.map((x) => x.by))].join(', '), amt: ox.held.n ? ox.held.sum : undefined,
    info: ox.held.n ? `${ox.held.n} bill chưa lập được hoá đơn · ${fmt(ox.held.sum)}đ chưa vào sổ` : 'Đã lập hoá đơn, còn chỗ cần xem', ...(ox.held.n ? { due: lateD('Chưa vào sổ', 0) } : {}) }] : []; /* OFF-1 2G */
  const sc = scs.flatMap((s): Task[] => { const t = remOf(s), due = scDue(s), ask = t?.startsWith('Hỏi hãng'); const ng = ppl?.users.find((u) => s.items.some((x) => x.who === u.id))?.name;
    const w = waitOf(s), wm = Math.max(1, Math.round((Date.now() - Date.parse(s.at)) / 6e4)), wt = wm < 60 ? `${wm} phút` : `${Math.floor(wm / 60)} giờ`; /* HEN-1 */
    return t ? [{ id: 'sc' + s.no, kind: w ? 'Khách đang chờ' : ask ? 'Hỏi hãng' : 'Sửa chữa', code: s.no, who: s.name, due: w ? { late: true, txt: 'Khách đang chờ', m: wm } : due, ...(ng ? { ng } : {}),
    info: `${w ? `nhận ${new Date(s.at).toTimeString().slice(0, 5)} · chờ ${wt}` : due && !ask ? 'hẹn ' + henT(s.hen) : due ? t.replace(/ \d+ ngày chưa về$/, '') : t} · ${s.items.filter((x) => !SHUT.includes(x.st)).length} món`, tel: s.phone ? [['Gọi khách', s.phone]] : undefined }] : []; });
  const dv7 = scs.flatMap((s) => s.items.flatMap((it): Task[] => { /* DV-7 */
    const c = code(s.no, it.i), tel: Task['tel'] = s.phone ? [['Gọi khách', s.phone]] : undefined;
    if (it.st === 'cho' && pos.can('bg_sc')) return [{ id: 'cb' + c, kind: 'Chờ báo giá', code: c, who: s.name, info: `${itName(it)} · ${it.de?.by ?? ''} đề nghị ${it.de?.lk?.length ?? 0} linh kiện${it.de?.note ? ` · “${it.de.note}”` : ''}` }];
    if (it.st === 'nhan') return [{ id: 'nk' + c, kind: 'Chưa kiểm', code: c, who: s.name, due: ktDue(it), ...(it.who && ppl?.users.find((u) => u.id === it.who) ? { ng: ppl.users.find((u) => u.id === it.who)!.name } : {}), /* SCX-1 C1: nhắc ngay khi tiếp nhận (trước: sau 1 ngày) */
      info: `${itName(it)} · nhận ${ddm(it.stAt)} · chờ ${agoT(it)} · ${it.who ? 'thợ ' + (ppl?.users.find((u) => u.id === it.who)?.name ?? '') : 'chưa ai nhận'}` }];
    if (DONE.includes(it.st) && it.goi === null) return [{ id: 'gk' + c, kind: 'Xong · gọi khách', code: c, who: s.name, info: `${itName(it)} · ${ST[it.st]} · hẹn ${henT(s.hen)}`, tel }];
    return [];
  }));
  const cost = pos.canCost ? scs.flatMap((s) => s.items.filter((x) => x.ext?.wait).map((x): Task => ({ id: 'th' + code(s.no, x.i), kind: 'Tiền hãng', code: code(s.no, x.i), who: x.ext!.to ?? '', info: 'Chưa ghi tiền hãng · ' + itName(x) }))) : [];
  /* DV-19 W4: còn dòng công / vật tư NCC chưa gõ giá khách (từ lúc nhận về) */
  const gkt = pos.canCost ? scs.flatMap((s) => s.items.filter((x) => gkMiss(x).length).map((x): Task => ({ id: 'tk' + code(s.no, x.i), kind: 'Giá khách', code: code(s.no, x.i), who: s.name,
    info: `Chưa tính giá khách · ${itName(x)} · ${gkMiss(x).length} dòng chưa gõ (${gkMiss(x).map((y) => y.n).join(', ')})${x.ext?.back ? ' · nhận về ' + ddm(x.ext.back) : ''}` }))) : [];
  const kd = useKiemRem(pos.canCost).data, kk = (kd?.last?.miss ?? []).filter((m) => kd!.items.some((x) => x.c === m.c))
    .map((m): Task => ({ id: 'kk' + m.c, kind: 'Kiểm kệ', code: m.c, who: '', info: `Không thấy khi kiểm kệ ${kd!.last!.at.slice(8, 10)}/${kd!.last!.at.slice(5, 7)}: ${m.name}${m.ke ? ` (kệ ${m.ke})` : ''}` }));
  const wk = (useWorkRem().data?.rows ?? []).filter((x) => !x.who && !x.back && typeof x.id === 'number')
    .map((x): Task => ({ id: 'wk' + x.id, kind: 'Chưa giao thợ', code: x.no, who: '', info: `${x.name} × ${x.q}`, hd: x.no, wk: x.id, wq: x.q, wpay: x.pay }));
  /* BH-4: dòng mã hàng tạm (mua ngoài) của đơn đặt đang mở mà tồn chưa đủ → Chạy hàng (nút chính mở hộp Nhập hàng điền sẵn) */
  const run = pos.docs.filter((d) => d.kind === 'order' && isOpen(d)).flatMap((d) => d.lines.filter((l) => l.tmp && remain(l) > stockOf(byId(l.pid), null)).map((l): Task => {
    const p = byId(l.pid), need = remain(l) - Math.max(0, stockOf(p, null));
    return { id: 'run' + d.no + l.pid, kind: 'Chạy hàng', code: `${p.name} × ${need} ${l.unit}`, who: d.no, info: `mua ngoài · ${l.tmp}${l.at ? ' · mua ở ' + l.at : ''}`, pid: l.pid, run: { pid: l.pid, qty: need, ...(p.costFix ? { buy: p.costFix } : {}) } };
  }));
  /* MH-5: kỳ trước chưa chốt · chưa nhập mức kỳ này · sắp hết kỳ, gần đạt mốc (pur.ck chỉ có ở Chủ / Người nhà) */
  const cks = ckDue(pos.pur).map(({ t, p, e }): Task => ({ id: `ck-${t}-${p.id}`, kind: 'CK NCC', code: `${p.name} · ${e.lbl}`, who: pos.pur.sup.find((x) => x.id === p.sid)?.name ?? '', ckSid: p.sid, due: t === 'chot' ? lateD(e.left < 0 ? `Hết kỳ ${-e.left} ngày` : 'Hết kỳ, chưa chốt', Math.max(1, -e.left)) : t === 'gan' && e.left <= 3 ? nearD(e.left ? `Còn ${e.left} ngày` : 'Hết kỳ hôm nay', e.left) : undefined, /* TRE */
    info: t === 'chot' ? `Kỳ đã hết, chưa chốt · tính được ${fmt(e.amt)}đ` : t === 'redo' ? 'NCC đổi mức mỗi kỳ: chưa nhập mức kỳ này'
      : e.items ? 'Gần đạt mốc: ' + e.items.filter((i) => i.nx && (i.nx.at - i.need) / i.nx.at >= 0.8).map((i) => `${i.nm} còn ${q2(i.need)} ${i.unit}`).join(' · ') : `Gần đạt mốc ${tierTxt(e.nx)} · còn ${fmt(e.need ?? 0)}đ` }));
  /* GN-1: chờ đóng gói (mọi người) · đã đóng gói chưa gửi (Chủ / Người nhà) — hiện ngay, quá 1 ngày đỏ */
  const c6r = scs.flatMap((s) => s.items.filter((x) => x.st === 'hang' && (x.ext?.c6 === 'cg' || (x.ext?.c6 === 'dg' && pos.canCost))).map((x): Task => {
    const c = code(s.no, x.i), e = x.ext!, d = e.c6d ? day(e.c6d) : 0, cg = e.c6 === 'cg';
    return { id: (cg ? 'cg' : 'cd') + c, kind: cg ? 'Chờ đóng gói' : 'Chờ gửi đi', code: c, who: s.name, ...(d >= 1 ? { due: lateD(`Trễ ${d} ngày`, d) } : {}),
      info: `${itName(x)}${pos.canCost && e.to ? ' · gửi ' + e.to : ''}${cg ? (e.ke2 ? ' · kệ chờ gửi ' + e.ke2 : '') : ` · đã đóng gói ${e.kien ?? 1} kiện`}${e.c6d ? ' · từ ' + ddm(e.c6d) : ''}` };
  }));
  /* người dùng 2026-12-07 (SC gửi NCC không có nhắc): món đang ở ngoài, chưa tới ngày Hỏi hãng / chưa trễ chuyển → vẫn hiện để khỏi quên */
  const ngo = scs.flatMap((s) => s.items.filter((x) => x.st === 'hang' && !atShop(x) && x.ext?.d && askLeft(x) >= 0 && !c6Late(x)).map((x): Task => {
    const c = code(s.no, x.i), e = x.ext!, d = day(e.d!), left = askLeft(x); /* GN-10 C4: có ngày NCC hẹn trả → nhắc theo ngày đó */
    return { id: 'ng' + c, kind: 'Đang ở ngoài', code: c, who: s.name, ...(left <= 1 ? { due: nearD(e.nhen ? (left <= 0 ? 'Hôm nay NCC hẹn trả' : 'Mai NCC trả') : left <= 0 ? 'Gọi hỏi hôm nay' : 'Mai gọi hỏi', left) } : {}),
      info: `${itName(x)}${pos.canCost && e.to ? ' · gửi ' + e.to : ''} · từ ${ddm(e.d!)} (${d ? d + ' ngày' : 'hôm nay'})${e.nhen ? ' · NCC hẹn ' + ddm(e.nhen) : ''}${e.mvd ? ' · vận đơn ' + e.mvd : ''}` };
  }));
  const dng = pos.canCost ? scs.flatMap((s) => s.items.filter((x) => x.dng?.at && !SHUT.includes(x.st)).map((x): Task => ({ id: 'dg' + code(s.no, x.i), kind: 'Gửi ngoài', code: code(s.no, x.i), who: s.name, info: `${itName(x)} · ${x.dng!.by}: “${x.dng!.why}”` }))) : []; /* NV-5 */
  return [...oxt, ...dng, ...c6r, ...ngo, ...dv7, ...sc, ...cost, ...gkt, ...kk, ...xeTasks(pos.pur, pos.canCost), ...(pos.canCost ? preTasks(pos.pur) : []), ...wk, ...run, ...cks, ...ss.filter((x) => x.st === 'kiem').map((x): Task => ({ id: 'bt' + x.id, kind: 'Báo thiếu', code: 'HĐ ' + x.hd, who: x.cust, info: x.what + (x.note ? ` · “${x.note}”` : ''), hd: x.hd, sh: x.id })),
    ...vs.map((x): Task => ({ id: 'vs' + x.code, kind: 'Phiếu sắp hết hạn', code: x.code, who: x.cn, due: nearD(x.left <= 0 ? 'Hết hạn hôm nay' : `Còn ${x.left} ngày`, x.left),
      info: `${fmt(x.v)}đ · hết hạn ${x.exp.slice(8, 10)}/${x.exp.slice(5, 7)} · phát ở HĐ ${x.inv}`, tel: [['Gọi khách', x.phone]] })),
    ...ta.map((x): Task => ({ id: 'ta' + x.no, kind: 'Đang ở NCC', code: x.no, who: x.sup, tn: x.no, due: x.late ? lateD(`${x.days} ngày ở NCC`, x.days) : undefined,
      info: `${x.kind === 'doi' ? 'NCC đổi' : 'NCC sửa'} · ${x.left} chưa về · gửi ${x.days ? x.days + ' ngày trước' : 'hôm nay'}` + (x.val != null ? ' · ' + fmt(x.val) + 'đ' : ''), tel: x.supPhone ? [['Gọi NCC', x.supPhone]] : undefined })),
    ...ts.map((x): Task => ({ id: 'tn' + x.no, kind: 'Trả NCC', code: x.no, who: x.sup, tn: x.no, due: lateD(`${x.xe ? 'Gửi xe' : 'Dừng'} ${x.days} ngày`, x.days), /* TRE: máy chủ chỉ trả phiếu đã quá hạn */ /* MH-6: đóng gói / gửi xe NCC chưa lấy → nhắc sau 2 ngày + nút gọi */
      info: (x.xe ? `Đã gửi xe ${x.xe} ${x.days} ngày, NCC chưa lấy` : x.st === 'goi' ? `Đã đóng gói ${x.days} ngày, NCC chưa tới lấy / chưa giao` : `${TNST[x.st] ?? x.st} · dừng ${x.days} ngày`) + (x.val != null ? ' · ' + fmt(x.val) + 'đ' : ''),
      tel: [...(x.xe && x.xePhone ? [['Gọi nhà xe', x.xePhone] as [string, string]] : []), ...(x.supPhone ? [['Gọi NCC', x.supPhone] as [string, string]] : [])] }))];
};
type VcSoon = { code: string; v: number; exp: string; left: number; cn: string; phone: string; inv: string };
const useVcSoon = (on: boolean) => useQuery({ queryKey: ['vc-soon'], queryFn: () => api.get<{ vouchers: VcSoon[] }>('sales/vouchers?soon=1'), enabled: !MOCK && on, refetchInterval: 300_000 });
export const useAskRem = () => useQuery({ queryKey: ['ask-rem'], queryFn: askApi.remind, refetchInterval: 300_000 /* RT-1: mảng hd / sc / mua (~3 giây) */ });
function AskRem() {
  const pos = usePos(), q = useAskRem(), qc = useQueryClient(), rs = q.data ?? [];
  if (!rs.length) return null;
  return <div className="mt-2 border border-line rounded-lg" data-testid="rem-ask">{rs.map((r) => <div key={r.id} data-ev={r.id} className="flex flex-wrap items-center gap-2 px-2 py-2 border-b border-line last:border-0">
    <span className="flex-1 min-w-0"><span className="tag inf">Báo khách có hàng</span> <b>{r.name}</b> <span className="text-muted">· {r.who || 'khách'} · <a className="underline" href={'tel:' + r.phone.replace(/\s/g, '')}>{r.phone}</a> · hỏi {r.d}</span></span>
    <button className="btn sm pri" onClick={() => void askApi.told(r.id).then((x) => { qc.setQueryData(['ask-rem'], x); pos.toast(`Đã báo ${r.who || r.phone}`); }, (e) => pos.toast(String(e instanceof Error ? e.message : e)))}>Đã báo</button></div>)}</div>;
}


/* VC-2 (DUYỆT WIREFRAME hd-dk1.html W4): việc một bước làm ngay trong hộp, không rời POS — "Mở phiếu" vẫn giữ cho phần đầy đủ.
   Giao hàng: chọn người giao (nhân viên) + Bắt đầu giao · đang giao → Đã giao · thu đủ · món gửi ngoài: NCC hẹn trả · báo giá hết hạn: Không chốt + lý do ·
   trả trước NCC: ghi NCC nói gì + nhắc lại sau n ngày (máy chủ ghi vào đơn mua). Máy chủ kiểm quyền như ở trang chính; ghi sổ nên không hoàn tác. */
function RemQuick({ r }: { r: Task }) {
  const pos = usePos(), qc = useQueryClient(), sr = useShipRem().data, scs = useScRem().data ?? [];
  const [drv, setDrv] = useState(''), [hen, setHen] = useState(''), [why, setWhy] = useState(''), [note, setNote] = useState(''), [nd, setNd] = useState(1), [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>, t: string, keys: string[][]) => {
    if (busy) return; setBusy(true);
    try { await f(); keys.forEach((k) => void qc.invalidateQueries({ queryKey: k })); pos.toast(t); } catch (e) { pos.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e))); }
    setBusy(false);
  };
  const wrap = (c: React.ReactNode) => <div className="col-span-full flex flex-wrap items-center gap-1.5 text-[12.5px] max-sm:[&>.btn]:flex-1 max-sm:[&>.btn]:!h-10 max-sm:[&>.fld]:!h-10" data-testid="rem-q"
    onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }}>{c}</div>;
  const mu = (t: string) => <span className="text-[11.5px] text-muted max-sm:basis-full">{t}</span>;
  const today = new Date().toLocaleDateString('sv');
  if (r.kind === 'Giao hàng' && r.id.startsWith('pg')) {
    const s = sr?.ships.find((x) => x.no === r.code);
    if (!s || s.how === 'lay') return null;
    if (s.st === 'cho') {
      const ds = (sr?.drivers ?? []).filter((x) => x.kind === 'nv'), v = drv || (ds.some((x) => x.id === s.drv) ? s.drv : ''), nm = ds.find((x) => x.id === v)?.name ?? '';
      return wrap(<><select className="fld !h-8 !w-auto max-w-52 max-sm:!max-w-none max-sm:flex-1 min-w-0" aria-label={'Người giao ' + s.no} data-testid="rq-drv" value={v} onChange={(e) => setDrv(e.target.value)}>
        <option value="">Chọn người giao…</option>{ds.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <button className="btn sm pri" data-testid="rq-start" disabled={!v || busy} onClick={() => void run(() => api.post('sales/ships', { no: s.no, do: 'start', drv: v, xfee: 0 }), `${s.no}: đang giao · ${nm}`, [['ships-rem']])}>Bắt đầu giao</button>
        {mu('xe ngoài / nhà xe: Mở phiếu')}</>);
    }
    if (s.st === 'dang' && !s.ckw) {
      const n = Math.max(0, (s.need ?? s.cod) - (s.ck ?? 0));
      return wrap(<><button className="btn sm pri" data-testid="rq-done" disabled={busy} onClick={() => void run(() => api.post('sales/ships', { no: s.no, do: 'done', may: store.quay }), `${s.no}: đã giao${n ? ' · thu đủ ' + fmt(n) + 'đ · chờ nộp tiền' : ''}`, [['ships-rem']])}>
        Đã giao{n ? ' · thu đủ ' + fmt(n) : ''}</button>{mu('thu thiếu / thất bại / nộp tiền: Mở phiếu')}</>);
    }
    if (s.st === 'nop') { /* GN-11: đã thu nhưng tiền còn ở người giao → nhãn + nhận tiền ngay tại dòng (chỉ phiếu này, tiền mặt); có phí xe / hàng mang về thì Mở phiếu */
      const got = s.got ?? 0, back = Object.values(s.ret ?? {}).some((q) => q > 0), easy = got > 0 && !s.xfee && !back;
      return wrap(<><span className="basis-full"><span className="tag warn !h-auto whitespace-normal" data-testid="rq-wait">{got ? 'Đã thu · chờ nộp tiền' : 'Đã giao · chờ xong phiếu'}</span></span>
        {easy && <button className="btn sm pri" data-testid="rq-nop" disabled={busy} title="Người giao đưa tiền mặt: ghi phiếu thu vào Sổ quỹ, phiếu sang Xong"
          onClick={() => void run(() => api.post('sales/ships', { do: 've', drv: s.drv, rows: [{ no: s.no }], nop: { acc: 'tm', how: 'du' } }), `${s.no}: đã nhận ${fmt(got)}đ tiền mặt từ ${s.drvName} · phiếu Xong`, [['ships-rem'], ['ships']])}>Đã nhận tiền mặt {fmt(got)}</button>}
        {mu(easy ? 'nộp chuyển khoản / nhiều phiếu một lần: Mở phiếu' : `còn ${[s.xfee ? 'phí xe' : '', back ? 'hàng khách trả mang về' : ''].filter(Boolean).join(' + ') || 'bước nộp tiền'}: Mở phiếu`)}</>);
    }
    return null;
  }
  const out = (() => { /* món đang ở NCC / hãng: "Đang ở ngoài" một món · "Hỏi hãng" cả phiếu → chỉ khi đúng một món ở ngoài */
    if (r.kind === 'Đang ở ngoài') return { no: r.code.replace(/-\d+$/, ''), i: +r.code.split('-').pop()! - 1 };
    if (r.kind !== 'Hỏi hãng') return null;
    const xs = scs.find((x) => x.no === r.code)?.items.filter((x) => x.st === 'hang' && !atShop(x) && x.ext?.d) ?? [];
    return xs.length === 1 ? { no: r.code, i: xs[0].i } : null;
  })();
  if (out) return wrap(<><label className="flex items-center gap-1.5 max-sm:w-full">NCC hẹn trả<input type="date" className="fld !h-8 !w-auto max-sm:flex-1" min={today} data-testid="rq-hen" value={hen} onChange={(e) => setHen(e.target.value)} /></label>
    <button className="btn sm pri" data-testid="rq-nhen" disabled={!hen || busy} onClick={() => void run(() => scApi.step(out.no, { i: out.i, a: 'nhen', nhen: hen }), `${code(out.no, out.i)}: đã ghi NCC hẹn trả ${ddm(hen)}`, [['sc']])}>Đã hỏi · lưu hẹn</button></>);
  if (r.doc && r.dw === 'exp' && pos.docs.find((x) => x.no === r.doc)?.kind === 'quote') {
    return wrap(<><select className="fld !h-8 !w-auto max-sm:flex-1 min-w-0" aria-label={'Lý do không chốt ' + r.doc} data-testid="rq-why" value={why} onChange={(e) => setWhy(e.target.value)}>
      <option value="">Lý do không chốt…</option>{quoteRules.reasons.map((x) => <option key={x}>{x}</option>)}</select>
      <button className="btn sm" data-testid="rq-kc" disabled={!why || busy} onClick={() => void run(() => pos.docAct(r.doc!, { a: 'result', cq: [], why }), `${r.doc}: đã đóng · Không chốt (${why})`, [])}>Không chốt</button></>);
  }
  if (r.kind === 'Trả trước NCC' && r.tn) {
    const d = new Date(Date.now() + (nd - 1) * 864e5).toLocaleDateString('sv'); /* qua ngày cần hàng mới thì nhắc lại: nhắc sau n ngày = ngày cần hàng hôm nay + n − 1 */
    return wrap(<><input className="fld !h-8 flex-[1_1_10rem] min-w-0" maxLength={120} placeholder="NCC nói gì (vd: thứ 2 gửi xe)" aria-label={'Ghi chú gọi NCC ' + r.tn} data-testid="rq-note" value={note} onChange={(e) => setNote(e.target.value)} />
      <select className="fld !h-8 !w-auto" aria-label="Nhắc lại sau" data-testid="rq-nd" value={nd} onChange={(e) => setNd(+e.target.value)}>{[1, 2, 3].map((n) => <option key={n} value={n}>Nhắc lại sau {n} ngày</option>)}</select>
      <button className="btn sm pri" data-testid="rq-ncc" disabled={busy} onClick={() => void run(async () => { const x = await api.put<{ pur: Parameters<typeof pos.purLoad>[0] }>(`purchase/orders/${encodeURIComponent(r.tn!)}`, { hen: d, note }); pos.purLoad(x.pur); },
        `${r.tn}: đã ghi gọi NCC · nhắc lại sau ${nd} ngày`, [])}>Đã gọi NCC</button></>);
  }
  return null;
}
