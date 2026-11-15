import { sortDue, lateD, nearD, type Due } from '../lib/due';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ckDue, q2, tierTxt } from '../lib/ck';
import { DUE, dueMin, dueTxt, whenTxt } from '../lib/when';
import { askApi } from '../lib/ask';
import { useEffect, useRef, useState } from 'react';
import { byId } from '../data/mock';
import { ccNum } from '../lib/cc';
import { noCost } from '../lib/items';
import { fmt } from '../lib/pricing';
import { Drop, Item } from '../ui/Drop';
import { Modal } from '../ui/Modal';
import { usePos, type Task, type RemKind } from './usePos';
import type { Ship } from '../ship/ShipPage';
import { api, MOCK } from '../lib/api';
import { InvModal } from './HistModal';
import { dm, isOpen, remain } from '../lib/docs';
import { xeDays, xeWaits, type Po, type PurState } from '../lib/pur';
import { stockOf } from '../lib/pricing';
import { Phone } from 'lucide-react';
import type { PurInit } from '../pur/PurModal';
import { ShortModal, useShorts, type Short } from './ShortModal';
import { WhoModal } from './WhoModal';
import { code, day, ddm, DONE, henT, itName, remOf, scApi, scDue, SHUT, ST } from '../lib/sc';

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
  'Tiền hãng': ['theo', 'Mở phiếu', 'DV-5: nhân viên nhận hàng về từ hãng / thợ, chưa ghi tiền. Mở phiếu, bấm Ghi tiền hãng'],
  /* DV-7: món sửa — nhân viên đã đề nghị linh kiện (chỉ Chủ / Người nhà) · nhận từ hôm trước chưa kiểm · xong mà chưa gọi khách */
  'Chờ báo giá': ['duyet', 'Báo giá', 'Nhân viên đã đề nghị linh kiện. Mở phiếu: linh kiện điền sẵn, gõ tiền công rồi Lưu báo giá — hoặc Trả lại đề nghị kèm lý do'],
  'Giá bán': ['duyet', 'Xem giá', 'MH-8: gợi ý giá bán sau phiếu nhập (vốn lệch > 5%). Từng dòng: Áp · Giữ giá cũ · để sau', true],
  'Chưa kiểm': ['theo', 'Mở phiếu', 'Món nhận từ hôm trước vẫn chưa kiểm tra. Mở phiếu, bấm Kiểm tra'],
  'Xong · gọi khách': ['theo', 'Mở phiếu', 'Món đã xong (hoặc không sửa được / khách từ chối). Gọi khách báo lấy rồi bấm Đã gọi khách: ghi nhật ký phiếu, ẩn nhắc'],
  'Kiểm kệ': ['theo', 'Mở phiếu', 'DV-C2: món khách gửi không thấy ở lần kiểm kệ gần nhất. Tìm lại trên kệ; lần kiểm sau thấy thì tự hết'],
  'Nhà xe': ['theo', 'Đã lấy', 'MH-7: NCC đã gửi hàng qua nhà xe, quá 1 ngày chưa lấy. Gọi nhà xe, lấy hàng về rồi bấm Đã lấy: mở đúng đơn mua và hộp Nhận hàng (cước điền sẵn)'],
  'Trả NCC': ['theo', 'Mở phiếu', 'Phiếu trả NCC chưa xong: đóng gói / gửi xe mà NCC chưa lấy (sau 2 ngày) hoặc dừng quá 7 ngày ở bước khác. Gọi nhà xe / NCC rồi mở đúng phiếu để làm tiếp'],
  'CK giao hàng': ['ck', 'Đã nhận tiền', 'Người giao đang chờ ở chỗ khách. Mở app ngân hàng: thấy đúng số + nội dung PG… thì bấm Đã nhận tiền (ghi phiếu thu "Thu COD (CK)", điện thoại người giao tự cập nhật); không thấy thì ⋯ Chưa thấy tiền'],
};
const F: [Grp | 'all' | 'tre', string][] = [['all', 'Tất cả'], ['tre', 'Đã trễ'], ['duyet', 'Cần duyệt'], ['theo', 'Theo dõi'], ['ck', 'Chuyển khoản chờ']];

/* TRE: nhãn hạn có chữ (không chỉ màu) — đã trễ: nền đỏ đặc · sắp trễ: vàng viền gạch. cls: màn rộng ở dòng 1, màn hẹp xuống đầu dòng 2 */
function DueTag({ r, cls }: { r: Task; cls: string }) {
  if (!r.due) return null;
  return <><span className={`tag ${r.due.late ? 'late' : 'warn soon'} ${cls}`} data-testid="rem-due" data-late={r.due.late}>{r.due.txt}</span> </>;
}
export function RemModal({ f0 = 'all', onClose, onInfo, onPur }: { f0?: Grp | 'all' | 'tre'; onClose: () => void; onInfo: (pid: string) => void; onPur: (init?: PurInit) => void }) {
  const pos = usePos();
  const [wg, setWg] = useState<Task | null>(null); /* HH-5b giao thợ */
  const [f, setF] = useState(f0), [sel, setSel] = useState(0), [open, setOpen] = useState<string | null>(null), [cost, setCost] = useState(''), [inv, setInv] = useState('');
  const qc = useQueryClient();
  /* GN2-1: xác nhận CK giao hàng ngay trong Việc cần làm */
  const ckShip = (r: Task, ok: boolean) => void api.post('sales/ships', { no: r.code, do: ok ? 'ckok' : 'ckno' }).then(() => {
    void qc.invalidateQueries({ queryKey: ['ships-rem'] }); void qc.invalidateQueries({ queryKey: ['ships'] });
    pos.toast(ok ? `Đã nhận ${fmt(r.amt ?? 0)}đ ${r.code} · phiếu thu Thu COD (CK) · điện thoại người giao tự cập nhật` : `Đã báo người giao: chưa thấy tiền ${r.code}`);
  }, (e) => pos.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e))));
  const shipT = [...shipTasks(useShipRem().data?.ships ?? [], pos.role !== 'nv', pos.can('ck_ok')), ...useMoreTasks()], [bt, setBt] = useState<Short | null>(null), shorts = useShorts().data ?? [];
  /* TRE: CK giao hàng trên cùng → đã trễ (lâu nhất đầu) → sắp trễ (gần hạn nhất đầu) → còn lại giữ thứ tự · tab Đã trễ */
  const inF = (r: Task, g: Grp | 'all' | 'tre') => g === 'all' || (g === 'tre' ? !!r.due?.late : K[r.kind][0] === g);
  /* VC-1: điện thoại — lọc theo loại việc (tóm tắt nhanh) · Hiện hết chi tiết (máy nhớ) */
  const [kf, setKf] = useState(''), [allD, setAllD] = useState(() => { try { return localStorage.getItem('spos.rem.all') === '1'; } catch { return false; } });
  const all = sortDue([...pos.remList(), ...shipT]), list = all.filter((r) => inF(r, f) && (!kf || r.kind === kf)), at = Math.min(sel, Math.max(0, list.length - 1));
  const sums = [...new Set(all.map((r) => r.kind))].map((k) => { const xs = all.filter((r) => r.kind === k); return { k, n: xs.length, amt: xs.reduce((a, r) => a + (r.amt ?? 0), 0), late: xs.filter((r) => r.due?.late).length }; });
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, [f]); /* VC-1: không cuộn mất tab lọc + tóm tắt trên điện thoại */

  const undo = (t: string, back: () => void) => pos.toast(t, { label: 'Hoàn tác', ms: 10000, fn: back });
  const go = (r: Task) => {
    const k = K[r.kind];
    const run = () => {
      if (r.doc) { const d = pos.docs.find((x) => x.no === r.doc); onClose(); if (d) pos.loadDoc(d); return; }
      if (r.kind === 'Chạy hàng') { onClose(); onPur(r.run ? { items: [{ pid: r.run.pid, vid: null, qty: r.run.qty, ...(r.run.buy ? { buy: r.run.buy } : {}) }], fresh: true } : undefined); return; }
      if (r.kind === 'Giá bán') { onClose(); location.hash = '#/mua-hang?sug=1'; return; } /* MH-8C3 */
      if (r.kind === 'Giao hàng') { onClose(); location.hash = '#/giao-nhan?pg=' + r.code; return; }
      if (r.kind === 'CK giao hàng') { ckShip(r, true); return; }
      if (r.sh) { const x = shorts.find((y) => y.id === r.sh); if (x) setBt(x); return; }
      if (r.kind === 'Chờ báo giá' && r.id.startsWith('cb')) { onClose(); location.hash = `#/dich-vu?sc=${r.code.replace(/-\d+$/, '')}&bg=${+r.code.split('-').pop()! - 1}`; return; } /* DV-7: mở sẵn khung báo giá */
      if ((r.kind === 'Sửa chữa' || r.kind === 'Hỏi hãng' || r.kind === 'Tiền hãng' || r.kind === 'Chưa kiểm' || r.kind === 'Xong · gọi khách') && /^(sc|th|nk|gk)/.test(r.id) || r.kind === 'Kiểm kệ' && r.id.startsWith('kk')) { onClose(); location.hash = '#/dich-vu?sc=' + r.code.replace(/-\d+$/, ''); return; } /* phiếu SC thật; việc mẫu (bản giả) giữ nút xong */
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
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    const r = list[at];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setSel(Math.max(0, Math.min(list.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))); }
    else if (!r) return;
    else if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); go(r); }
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
      <AskRem />
      <div ref={box} tabIndex={0} onKeyDown={keys} data-testid="rem-list" aria-label="Việc cần làm: ↑↓ chọn, Enter nút chính, Space chi tiết, L để sau" className="mt-2 focus:outline-none">
        {!list.length && <p className="text-muted text-center py-8 m-0">Không còn việc ở mục này</p>}
        {list.map((r, i) => {
          const k = K[r.kind], on = i === at, op = open === r.id || allD, p = r.pid ? byId(r.pid) : null;
          return (
            <div key={r.id} data-rid={r.id} aria-selected={on} onClick={(e) => { if ((e.target as HTMLElement).closest('button,input')) return; setSel(i); setOpen(op ? null : r.id); box.current?.focus(); }}
              data-late={r.due ? +r.due.late : undefined}
              className={`grid grid-cols-[minmax(0,1fr)_auto] max-sm:grid-cols-1 items-center gap-x-2 gap-y-1 px-2 py-2 border-b border-line cursor-pointer ${on ? 'bg-primary/8' : 'hover:bg-surface-2'} ${r.due ? r.due.late ? 'shadow-[inset_5px_0_0_var(--color-danger)] pl-3' : 'shadow-[inset_5px_0_0_var(--color-warning)] pl-3' : on ? 'shadow-[inset_3px_0_0_var(--color-primary)]' : ''}`}>
              <div className="min-w-0">
                <div className="flex items-baseline gap-1 min-w-0 whitespace-nowrap max-sm:flex-wrap max-sm:whitespace-normal"><span className={`tag shrink-0 ${k[0] === 'duyet' ? 'warn' : k[0] === 'ck' ? 'inf' : ''}`}>{r.kind}</span><DueTag r={r} cls="shrink-0 max-sm:hidden" />
                  <b className="truncate min-w-0 max-sm:basis-full max-sm:overflow-visible max-sm:whitespace-normal max-sm:break-words max-sm:text-[14px]" data-testid="rem-code">{r.code}</b>
                  <span className="text-muted truncate min-w-0 shrink-[999] max-sm:overflow-visible max-sm:whitespace-normal max-sm:break-words" data-testid="rem-who"><span className="max-sm:hidden">· </span>{r.who}</span>
                  {r.tel?.[0] && <a className="sm:hidden btn sm !h-6 num" data-testid="rem-call" href={'tel:' + r.tel[0][1].replace(/\s/g, '')} onClick={(e) => e.stopPropagation()}><Phone />{r.tel[0][1]}</a>}</div>
                <div className="text-[12px] text-muted max-sm:break-words"><DueTag r={r} cls="sm:hidden" />{r.info}</div>
              </div>
              <div className="flex items-center gap-1 max-sm:w-full max-sm:[&>*]:!h-10">
                {r.hd && <button className="btn sm" data-testid="rem-hd" onClick={() => setInv(r.hd!)}>Xem HĐ</button>}
                {r.id.startsWith('gk') && <button className="btn sm" data-testid="rem-goi" onClick={() => void goi(r)}>Đã gọi khách</button>}
                <button className="btn sm pri max-sm:flex-1 max-sm:order-first" data-testid="rem-go" onClick={() => go(r)}>{k[1]}{k[3] && !pos.canCost ? ' (PIN)' : ''}</button>
                <Drop right label="⋯" title="Để sau · mở trang đầy đủ" className="btn sm ghost">
                  {[1, 3, 7].map((d) => <Item key={d} k={d === 1 ? 'L' : undefined} onClick={() => later(r, d)}>Để sau {d} ngày</Item>)}
                  {r.kind === 'CK giao hàng' && <Item onClick={() => ckShip(r, false)}>Chưa thấy tiền</Item>}
                  {r.kind === 'Chuyển khoản' && <Item onClick={() => pos.guard(`Ghi nợ khách ${r.who} ${fmt(r.amt ?? 0)}đ (chuyển khoản không về).`, () => ck(r, false))}>Không thấy tiền → ghi nợ khách</Item>}
                  <Item onClick={() => { onClose(); location.hash = r.doc ? '#/bao-gia' : r.pid ? '#/hang-hoa' : '#/'; if (!r.doc && !r.pid) pos.toast(r.kind + ': trang riêng chưa có (chưa vẽ)'); }}>Mở trang đầy đủ</Item>
                </Drop>
              </div>
              {op && (
                <div className="col-span-full text-[12.5px] border-t border-dashed border-line pt-1.5 max-sm:break-words" data-testid="rem-detail">
                  {k[2]}
                  {r.kind === 'Hàng chờ duyệt' && p && noCost(p) && <label className="flex items-center gap-2 mt-1.5">Giá vốn / {p.units[0].n}
                    <input id="rd-cost" className="fld !h-8 !w-36" placeholder="số hoặc mã chữ" value={cost} onChange={(e) => setCost(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); go(r); } }} />
                    {cost && <span className="text-muted num">= {fmt(ccNum(cost))}đ</span>}</label>}
                  {p && <button className="btn sm ml-2" onClick={() => { onClose(); onInfo(p.id); }}>Thông tin hàng</button>}
                  {r.tel && <div className="flex flex-wrap gap-1.5 mt-1.5" data-testid="rem-tel">{r.tel.map(([t, n]) => <a key={t} className="btn sm" href={'tel:' + n.replace(/\s/g, '')}><Phone />{t} <span className="num whitespace-nowrap">{n}</span></a>)}</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {inv && <InvModal no={inv} onClose={() => setInv('')} />}
      {bt && <ShortModal s={bt} onClose={() => { setBt(null); box.current?.focus(); }} />}
      {wg && <WhoModal title={`${wg.code} · ${wg.info}`} unit="lần" pay0={(wg.wpay ?? 0) / (wg.wq || 1)} onClose={() => { setWg(null); box.current?.focus(); }}
        onPick={(w) => { if (!w) { setWg(null); return; } api.post(`sales/work/${wg.wk}`, { who: w.w, pay: w.pay }).then(() => { void qc.invalidateQueries({ queryKey: ['work-rem'] }); pos.toast(`Đã giao ${wg.code} cho ${w.n}`); setWg(null); box.current?.focus(); }, (e) => pos.toast('Chưa lưu được: ' + (e instanceof Error ? e.message : String(e)))); }} />}
      <p className="text-[11.5px] text-muted mt-2 mb-0">↑↓ chọn · Enter nút chính · Space chi tiết · L để sau 1 ngày · hoàn tác 10 giây.{!pos.canCost && ' Nhân viên ngoài: việc có (PIN) cần PIN Người nhà / Chủ.'} Việc "để sau" nhớ ở máy này.</p>
    </Modal>
  );
}

/* KH-4 Báo khách có hàng: món khách hỏi đã thêm, tồn > 0, lần hỏi có SĐT chưa báo (máy chủ purchase/asks/remind) */
/* GP-1/2 Giao nhận: Chờ giao + Đang giao (mọi người) · Chờ nộp tiền (Chủ / Người nhà); trễ hẹn lên đầu. Nút Việc đếm cùng danh sách này (mỗi phút) */
export const useShipRem = () => useQuery({ queryKey: ['ships-rem'], queryFn: () => api.get<{ ships: Ship[] }>('sales/ships?days=1'), enabled: !MOCK,
  refetchInterval: (q) => (q.state.data?.ships.some((x) => x.ckw) ? 15_000 : 20_000) }); /* GN2-1: CK người giao gửi hiện ở POS trong ~20 giây; có CK chờ thì 15 giây */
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
  return [...cks, ...ss.filter((x) => x.st === 'cho' || x.st === 'dang' || (mgr && x.st === 'nop'))
    .map((x) => { const m = x.st !== 'nop' ? dueMin(x.when) : null; /* GH-2: có giờ → theo phút; chỉ có ngày → trễ khi qua ngày */
      return { x, m, late: m != null ? m < 0 : x.st !== 'nop' && /^\d{4}-\d{2}-\d{2}/.test(x.when) && x.when.slice(0, 10) < today }; })
    .sort((a, b) => +b.late - +a.late || +(b.m != null && b.m <= DUE) - +(a.m != null && a.m <= DUE) || (a.m ?? 1e9) - (b.m ?? 1e9))
    .map(({ x, m, late }): Task => ({ id: 'pg' + x.no, kind: 'Giao hàng', code: x.no, who: x.name, hd: x.hd, due: shipDue(x, m, late, today),
      info: (x.st === 'cho' ? `Chờ giao${x.zone ? ' · ' + x.zone : ''}${x.when ? ' · hẹn ' + (/^\d{4}-/.test(x.when) ? whenTxt(x.when) : x.when) : ''}${x.drvName ? ' · ' + x.drvName : ' · chưa chọn người giao'}`
        : x.st === 'dang' ? `Đang giao · ${x.drvName}` : `Đã giao · ${x.drvName} chưa nộp ${fmt(x.got ?? 0)}đ`) + (x.st !== 'nop' && x.cod ? ' · COD ' + fmt(x.need ?? x.cod) : '') }))];
};
/* MH-7: hàng NCC gửi nhà xe chưa lấy, từ ngày gửi ≥ 1 ngày (Việc cần làm; Giao nhận dùng cùng danh sách, không lọc ngày) */
export const xeLine = (o: Po, S: PurState, mgr: boolean) => `${o.xe!.k} kiện · ${S.sup.find((x) => x.id === o.sid)?.name ?? ''} · gửi ${dm(-xeDays(o.xe!))}`
  + (mgr && o.xe!.cuoc && o.xe!.cuocBy === 'ch' ? ` · cước ${fmt(o.xe!.cuoc)}đ trả khi lấy` : '');
const xeTasks = (S: PurState, mgr: boolean) => xeWaits(S).filter((o) => xeDays(o.xe!) >= 1).map((o): Task => ({ id: 'xe' + o.no, kind: 'Nhà xe', code: o.no, who: o.xe!.xeName, tn: o.no,
  due: xeDays(o.xe!) >= 2 ? lateD(`${xeDays(o.xe!)} ngày chưa lấy`, xeDays(o.xe!)) : nearD('1 ngày chưa lấy', 0), /* TRE: ≥ 2 ngày đỏ, 1 ngày vàng */
  info: `${xeLine(o, S, mgr)} · ${xeDays(o.xe!)} ngày chưa lấy`, tel: o.xe!.xePhone ? [['Gọi nhà xe', o.xe!.xePhone]] : undefined }));
/* BH-1 báo thiếu đang kiểm + MH-2 phiếu trả NCC dừng quá 7 ngày (máy chủ lọc; nhân viên chỉ thấy gom / đóng gói, không giá) */
const useTnStale = () => useQuery({ queryKey: ['tn-stale'], queryFn: () => api.get<{ no: string; sup: string; supPhone: string; st: string; days: number; xe: string; xePhone: string; val?: number }[]>('purchase/tns'), enabled: !MOCK, refetchInterval: 300_000 });
const TNST: Record<string, string> = { gom: 'Đang gom', goi: 'Đã đóng gói', giao: 'Đã giao NCC · chờ NCC xác nhận' };
/* HH-5b: việc công chưa giao thợ (mọi kỳ) */
interface WkRow { id: number; no: string; name: string; q: number; who: string; back: boolean; pay?: number }
export const useWorkRem = () => useQuery({ queryKey: ['work-rem'], queryFn: () => api.get<{ rows: WkRow[] }>('sales/work'), enabled: !MOCK, refetchInterval: 60_000 });
/* DV-C1: phiếu sửa — sắp tới / quá hẹn, chờ khách duyệt > 2 ngày, xong chưa lấy quá số ngày nhắc (nút Gọi khách) */
export const useScRem = () => useQuery({ queryKey: ['sc', ''], queryFn: () => scApi.list(), enabled: !MOCK, refetchInterval: 60_000 }); /* DV-7B: số nút Sửa / BH làm mới mỗi 60 giây */
/* DV-C2: món không thấy ở lần kiểm kệ gần nhất (còn ở tiệm) → việc của Chủ / Người nhà cho tới lần kiểm sau thấy lại */
const useKiemRem = (on: boolean) => useQuery({ queryKey: ['sc-kiem'], queryFn: () => scApi.kiem(), enabled: !MOCK && on, refetchInterval: 300_000 });
export const useMoreTasks = (): Task[] => {
  const pos = usePos(), ss = useShorts().data ?? [], ts = useTnStale().data ?? [];
  const scs = useScRem().data ?? [];
  const sc = scs.flatMap((s): Task[] => { const t = remOf(s), due = scDue(s), ask = t?.startsWith('Hỏi hãng'); return t ? [{ id: 'sc' + s.no, kind: ask ? 'Hỏi hãng' : 'Sửa chữa', code: s.no, who: s.name, due,
    info: `${due && !ask ? 'hẹn ' + henT(s.hen) : due ? t.replace(/ \d+ ngày chưa về$/, '') : t} · ${s.items.filter((x) => !SHUT.includes(x.st)).length} món`, tel: s.phone ? [['Gọi khách', s.phone]] : undefined }] : []; });
  const dv7 = scs.flatMap((s) => s.items.flatMap((it): Task[] => { /* DV-7 */
    const c = code(s.no, it.i), tel: Task['tel'] = s.phone ? [['Gọi khách', s.phone]] : undefined;
    if (it.st === 'cho' && pos.can('bg_sc')) return [{ id: 'cb' + c, kind: 'Chờ báo giá', code: c, who: s.name, info: `${itName(it)} · ${it.de?.by ?? ''} đề nghị ${it.de?.lk?.length ?? 0} linh kiện${it.de?.note ? ` · “${it.de.note}”` : ''}` }];
    if (it.st === 'nhan' && day(it.stAt) >= 1) return [{ id: 'nk' + c, kind: 'Chưa kiểm', code: c, who: s.name, info: `${itName(it)} · nhận ${ddm(it.stAt)} · ${s.by}` }];
    if (DONE.includes(it.st) && it.goi === null) return [{ id: 'gk' + c, kind: 'Xong · gọi khách', code: c, who: s.name, info: `${itName(it)} · ${ST[it.st]} · hẹn ${henT(s.hen)}`, tel }];
    return [];
  }));
  const cost = pos.canCost ? scs.flatMap((s) => s.items.filter((x) => x.ext?.wait).map((x): Task => ({ id: 'th' + code(s.no, x.i), kind: 'Tiền hãng', code: code(s.no, x.i), who: x.ext!.to ?? '', info: 'Chưa ghi tiền hãng · ' + itName(x) }))) : [];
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
  return [...dv7, ...sc, ...cost, ...kk, ...xeTasks(pos.pur, pos.canCost), ...wk, ...run, ...cks, ...ss.filter((x) => x.st === 'kiem').map((x): Task => ({ id: 'bt' + x.id, kind: 'Báo thiếu', code: 'HĐ ' + x.hd, who: x.cust, info: x.what + (x.note ? ` · “${x.note}”` : ''), hd: x.hd, sh: x.id })),
    ...ts.map((x): Task => ({ id: 'tn' + x.no, kind: 'Trả NCC', code: x.no, who: x.sup, tn: x.no, due: lateD(`${x.xe ? 'Gửi xe' : 'Dừng'} ${x.days} ngày`, x.days), /* TRE: máy chủ chỉ trả phiếu đã quá hạn */ /* MH-6: đóng gói / gửi xe NCC chưa lấy → nhắc sau 2 ngày + nút gọi */
      info: (x.xe ? `Đã gửi xe ${x.xe} ${x.days} ngày, NCC chưa lấy` : x.st === 'goi' ? `Đã đóng gói ${x.days} ngày, NCC chưa tới lấy / chưa giao` : `${TNST[x.st] ?? x.st} · dừng ${x.days} ngày`) + (x.val != null ? ' · ' + fmt(x.val) + 'đ' : ''),
      tel: [...(x.xe && x.xePhone ? [['Gọi nhà xe', x.xePhone] as [string, string]] : []), ...(x.supPhone ? [['Gọi NCC', x.supPhone] as [string, string]] : [])] }))];
};
export const useAskRem = () => useQuery({ queryKey: ['ask-rem'], queryFn: askApi.remind, refetchInterval: 60_000 });
function AskRem() {
  const pos = usePos(), q = useAskRem(), qc = useQueryClient(), rs = q.data ?? [];
  if (!rs.length) return null;
  return <div className="mt-2 border border-line rounded-lg" data-testid="rem-ask">{rs.map((r) => <div key={r.id} data-ev={r.id} className="flex flex-wrap items-center gap-2 px-2 py-2 border-b border-line last:border-0">
    <span className="flex-1 min-w-0"><span className="tag inf">Báo khách có hàng</span> <b>{r.name}</b> <span className="text-muted">· {r.who || 'khách'} · <a className="underline" href={'tel:' + r.phone.replace(/\s/g, '')}>{r.phone}</a> · hỏi {r.d}</span></span>
    <button className="btn sm pri" onClick={() => void askApi.told(r.id).then((x) => { qc.setQueryData(['ask-rem'], x); pos.toast(`Đã báo ${r.who || r.phone}`); }, (e) => pos.toast(String(e instanceof Error ? e.message : e)))}>Đã báo</button></div>)}</div>;
}

